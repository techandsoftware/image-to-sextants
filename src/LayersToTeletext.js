// SPDX-FileCopyrightText: 2026 Rob Hardy
// SPDX-License-Identifier: GPL-2.0-or-later
import { ImageToSextants } from './ImageToSextants.js';

// Flatten up to 8 layers of pixels into teletext rows.
//
// Each layer is a one-channel image (all the same size), drawn in its own foreground colour,
// contiguous or separated, over a single background colour. A cell can only show one
// foreground colour, and every change of colour or contiguous/separated takes a cell (a
// spacing attribute, shown as a gap), so:
//   - a cell belongs to the topmost layer with any lit pixel in it. Lower layers' pixels in
//     that cell are dropped, unless they're drawn the same way (colour and pixel type)
//   - the attributes for a change go in empty cells if there are any at the change, otherwise
//     they replace cells of the lower of the two layers, so the gaps are in the layer below.
//     A lower layer's run too short to hold them (and anything else) isn't shown at all, so
//     an upper layer never loses cells to a lower one
//   - every row starts with the same number of attribute cells (see countLeadingAttributeCells), so rows
//     don't shift sideways when they start with different layers. A separated layer counts
//     even when transparent, so making a layer transparent doesn't change the layout

const COLOURS = {
    black:   '\x10',
    red:     '\x11',
    green:   '\x12',
    yellow:  '\x13',
    blue:    '\x14',
    magenta: '\x15',
    cyan:    '\x16',
    white:   '\x17',
};
const CONTIGUOUS = '\x19', SEPARATED = '\x1a', NEW_BACKGROUND = '\x1d';
const MAX_LAYERS = 8;

// The number of attribute cells at the start of each row. layers and options as for
// layersToTeletextG1Rows, but the layers don't need buffers
export function countLeadingAttributeCells(layers, options = {}) {
    const { background } = validateLayers(layers, options, false);
    return (layers.some(l => l.separated) ? 1 : 0) + (background == 'black' ? 0 : 2) + 1;
}

// layers: up to 8, top first, each { buffer, colour, separated }:
//   buffer: one-channel raw image, as for ImageToSextants (> 127 is lit)
//   colour: teletext colour, or 'transparent' (not drawn)
//   separated: boolean
// width: image width in pixels
// options.background: background colour (default 'black')
// Returns: teletext rows (attributes and G1 mosaic bytes)
export function layersToTeletextG1Rows(layers, width, options = {}) {
    const { visible, background } = validateLayers(layers, options);
    if (layers.length == 0) return [];
    // the size comes from any layer; only the visible ones are drawn
    const { _numRows: numRows, _numCols: numCols } = new ImageToSextants(layers[0].buffer, width);
    const sextants = visible.map(l => new ImageToSextants(l.buffer, width));
    const leading = leadingAttributes(layers, background);
    const rows = [];
    for (let r = 0; r < numRows; r++) rows.push(rowToTeletext(sextants, visible, r, numCols, leading));
    return rows;
}

const NO_LAYER_STYLE = { colour: 'white', separated: false };   // for rows when nothing is visible

// One teletext row. styles: the visible layers. leading(style): the row-start attributes
function rowToTeletext(sextants, styles, r, numCols, leading) {
    const { owner, cells } = findCellOwners(sextants, styles, r, numCols);
    // which cells can be shown, leaving room for the attributes between layers
    makeRoomForAttributes(owner, styles);
    for (let c = 0; c < numCols; c++) if (owner[c] < 0) cells[c] = ' ';
    // start in the style of the row's first layer (or the top layer if the row is empty)
    const first = styles[owner.find(o => o >= 0) ?? 0] ?? NO_LAYER_STYLE;
    placeAttributes(cells, owner, styles, first);
    return leading(first) + cells.join('');
}

// A function giving the attributes at the start of a row that starts in a given style:
// background, then colour, with contiguous/separated first if any layer is separated
// (transparent ones too, see top), so every row has the same number
function leadingAttributes(layers, background) {
    const backgroundAttributes = background == 'black' ? '' : COLOURS[background] + NEW_BACKGROUND;
    const anySeparated = layers.some(l => l.separated);
    return style => {
        const separatedAttribute = !anySeparated ? '' : style.separated ? SEPARATED : CONTIGUOUS;
        return separatedAttribute + backgroundAttributes + COLOURS[style.colour];
    };
}

// Which layer owns each cell in row r (-1: none), and the mosaic byte each cell shows
function findCellOwners(sextants, styles, r, numCols) {
    const owner = new Int8Array(numCols).fill(-1);
    const cells = new Array(numCols).fill(' ');
    for (let c = 0; c < numCols; c++) {
        const i = sextants.findIndex(layer => layer.getValueFromSextants(c, r));
        if (i < 0) continue;
        owner[c] = i;
        cells[c] = toG1Char(cellValue(sextants, styles, i, c, r));
    }
    return { owner, cells };
}

// the pixels layer i shows in a cell: its own, and those of lower layers drawn the same way
// (colour and pixel type), which can share the cell
function cellValue(sextants, styles, i, c, r) {
    let value = 0;
    for (let j = i; j < sextants.length; j++) {
        if (isSameStyle(styles[i], styles[j])) value |= sextants[j].getValueFromSextants(c, r);
    }
    return value;
}

// Put the attributes for each change of style along the row in the empty cells just before
// it (makeRoomForAttributes has left room). style: the style at the start of the row
function placeAttributes(cells, owner, styles, style) {
    for (const run of findRuns(owner)) {
        const attributes = attributesForChange(style, styles[run.owner]);
        attributes.forEach((attribute, k) => { cells[run.start - attributes.length + k] = attribute; });
        style = styles[run.owner];
    }
}

const isSameStyle = (a, b) => a.colour == b.colour && a.separated == b.separated;

// the attributes to change from one style to another
function attributesForChange(from, to) {
    const attributes = [];
    if (to.colour != from.colour) attributes.push(COLOURS[to.colour]);
    if (to.separated != from.separated) attributes.push(to.separated ? SEPARATED : CONTIGUOUS);
    return attributes;
}

// runs of cells shown by the same layer: { owner, start, end } (end inclusive)
function findRuns(owner) {
    const runs = [];
    for (let c = 0; c < owner.length; c++) {
        if (owner[c] < 0) continue;
        const last = runs[runs.length - 1];
        if (last && last.owner == owner[c] && last.end == c - 1) last.end = c;
        else runs.push({ owner: owner[c], start: c, end: c });
    }
    return runs;
}

// Blank cells (owner -1) until there are enough empty cells between each pair of runs for
// the attributes that change from one to the other. Cells are only ever taken from the
// lower of the two layers, at the edge next to the other run; if its run is too short, all
// of it goes. So an upper layer never loses cells to a lower one
function makeRoomForAttributes(owner, styles) {
    for (;;) {
        const runs = findRuns(owner);
        let changed = false;
        for (let i = 1; i < runs.length && !changed; i++) {
            const a = runs[i - 1], b = runs[i];
            const short = attributesForChange(styles[a.owner], styles[b.owner]).length - (b.start - a.end - 1);
            if (short <= 0) continue;
            if (a.owner > b.owner) {   // a is lower: blank its end
                for (let c = Math.max(a.start, a.end - short + 1); c <= a.end; c++) owner[c] = -1;
            } else {                   // b is lower: blank its start
                for (let c = b.start; c <= Math.min(b.end, b.start + short - 1); c++) owner[c] = -1;
            }
            changed = true;
        }
        if (!changed) return;
    }
}

function validateLayers(layers, options, withBuffers = true) {
    if (!Array.isArray(layers)) throw new Error('E141 layersToTeletextG1Rows: layers should be an array');
    if (layers.length > MAX_LAYERS) throw new Error(`E142 layersToTeletextG1Rows: at most ${MAX_LAYERS} layers`);
    for (const l of layers) validateLayer(l, withBuffers && layers[0].buffer?.length);
    const background = options.background ?? 'black';
    if (!(background in COLOURS)) throw new Error(`E148 bad background: ${background}`);
    const visible = layers.filter(l => l.colour != 'transparent').map(l => ({ ...l, separated: !!l.separated }));
    return { visible, background };
}

// size: the buffer length every layer should have, or false not to check the buffers
function validateLayer(layer, size) {
    if (layer.colour != 'transparent' && !(layer.colour in COLOURS)) throw new Error(`E144 bad layer colour: ${layer.colour}`);
    if (size !== false && layer.buffer?.length !== size) throw new Error('E145 layersToTeletextG1Rows: layers should be the same size');
}

// 6-bit sextant value -> G1 mosaic byte (0x20-0x3f, 0x60-0x7f)
const toG1Char = value => String.fromCharCode(value < 0x20 ? value + 0x20 : value + 0x40);
