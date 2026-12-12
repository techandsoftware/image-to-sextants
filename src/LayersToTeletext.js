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
//     that cell are dropped
//   - the attributes for a change go in empty cells if there are any at the change, otherwise
//     they replace cells of the lower of the two layers, so the gaps are in the layer below
//   - every row starts with the same number of attribute cells (see leadingCells), so rows
//     don't shift sideways when they start with different layers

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
export function leadingCells(layers, options = {}) {
    const { visible, background } = _check(layers, options, false);
    return _leading(visible, background);
}

// layers: top first, each { buffer, colour, separated }. buffer is a one-channel raw image
// like the ImageToSextants constructor takes (> 127 is lit); colour is a teletext colour or
// 'transparent' (the layer isn't drawn); separated is a boolean.
// options.background: the background colour, default 'black'.
// Returns an array of strings: teletext rows of attributes and G1 mosaic bytes
export function layersToTeletextG1Rows(layers, width, options = {}) {
    const { visible, background } = _check(layers, options);
    if (visible.length == 0 && layers.length == 0) return [];
    const sextants = (visible.length ? visible : layers).map(l => new ImageToSextants(l.buffer, width));
    const numRows = sextants[0]._numRows, numCols = sextants[0]._numCols;
    const styles = visible.length ? visible : [{ colour: 'white', separated: false }];
    const anySeparated = visible.some(l => l.separated);
    const backgroundCodes = background == 'black' ? '' : COLOURS[background] + NEW_BACKGROUND;

    const rows = [];
    for (let r = 0; r < numRows; r++) {
        // which layer owns each cell (-1: none) and the mosaic byte it shows
        const owner = new Int8Array(numCols).fill(-1);
        const cells = new Array(numCols).fill(' ');
        for (let c = 0; c < numCols; c++) {
            for (let i = 0; i < visible.length; i++) {
                const value = sextants[i].getValueFromSextants(c, r);
                if (value) {
                    owner[c] = i;
                    cells[c] = _g1(value);
                    break;
                }
            }
        }

        // start in the style of the row's first layer (or the top layer if the row is empty)
        const first = owner.find(o => o >= 0) ?? 0;
        let colour = styles[first].colour, separated = styles[first].separated;
        let leading = backgroundCodes + COLOURS[colour];
        if (anySeparated) leading = (separated ? SEPARATED : CONTIGUOUS) + leading;

        // changes of style along the row
        const isCode = new Uint8Array(numCols);
        let last = -1;   // the last cell showing a layer
        for (let c = 0; c < numCols; c++) {
            const o = owner[c];
            if (o < 0 || isCode[c]) continue;
            const style = styles[o];
            const codes = [];
            if (style.colour != colour) codes.push(COLOURS[style.colour]);
            if (style.separated != separated) codes.push(style.separated ? SEPARATED : CONTIGUOUS);
            if (codes.length) {
                const at = _place(codes.length, c, last, owner, isCode, numCols);
                at.forEach((p, k) => { cells[p] = codes[k]; isCode[p] = 1; });
                colour = style.colour; separated = style.separated;
            }
            if (!isCode[c]) last = c;
        }
        rows.push(leading + cells.join(''));
    }
    return rows;
}

// Where to put n attribute cells for a change of style at cell c (last: the previous cell
// showing a layer, or -1). Empty cells between them first, then cells of the lower layer:
// the end of the run before (a gap before the upper layer) or the start of the run at c (a
// gap after the upper layer). Returns the cell positions, in order
function _place(n, c, last, owner, isCode, numCols) {
    const free = [];
    for (let p = c - 1; p > last && free.length < n; p--) if (!isCode[p]) free.unshift(p);
    let need = n - free.length;
    if (need == 0) return free;

    const upperIsNew = last < 0 || owner[c] < owner[last];
    const before = [];
    if (upperIsNew) {
        // take from the end of the run before, as long as it's the same layer and not codes
        for (let p = last; p >= 0 && before.length < need && owner[p] == owner[last] && !isCode[p]; p--) before.unshift(p);
        need -= before.length;
    }
    // what's still needed comes from the start of the run at c
    const after = [];
    for (let p = c; p < numCols && after.length < need; p++) after.push(p);
    return [...before, ...free, ...after];
}

function _check(layers, options, withBuffers = true) {
    if (!Array.isArray(layers)) throw new Error('E120 layersToTeletextG1Rows: layers should be an array');
    if (layers.length > MAX_LAYERS) throw new Error(`E121 layersToTeletextG1Rows: at most ${MAX_LAYERS} layers`);
    for (const l of layers) {
        if (l.colour != 'transparent' && !(l.colour in COLOURS)) throw new Error(`E123 bad layer colour: ${l.colour}`);
        if (withBuffers && l.buffer?.length != layers[0].buffer?.length) throw new Error('E124 layersToTeletextG1Rows: layers should be the same size');
    }
    const background = options.background ?? 'black';
    if (!(background in COLOURS)) throw new Error(`E127 bad background: ${background}`);
    const visible = layers.filter(l => l.colour != 'transparent').map(l => ({ ...l, separated: !!l.separated }));
    return { visible, background };
}

function _leading(visible, background) {
    return (visible.some(l => l.separated) ? 1 : 0) + (background == 'black' ? 0 : 2) + 1;
}

// 6-bit sextant value -> G1 mosaic byte (0x20-0x3f, 0x60-0x7f)
const _g1 = value => String.fromCharCode(value < 0x20 ? value + 0x20 : value + 0x40);
