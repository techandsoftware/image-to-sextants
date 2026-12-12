// SPDX-FileCopyrightText: 2026 Rob Hardy
// SPDX-License-Identifier: GPL-2.0-or-later

import test from 'ava';

import { ImageToSextants, layersToTeletextG1Rows, leadingCells } from '../../src/ImageToSextants.js';

// A one-row image from a string of cells: 'X' all 6 pixels lit, '.' none lit,
// 'o' only the top-left pixel lit
function cellsToBuffer(cells) {
    const width = cells.length * 2;
    const buffer = new Uint8Array(width * 3);
    [...cells].forEach((cell, c) => {
        for (let y = 0; y < 3; y++) for (let x = 0; x < 2; x++) {
            const lit = cell == 'X' || (cell == 'o' && x == 0 && y == 0);
            buffer[y * width + c * 2 + x] = lit ? 255 : 0;
        }
    });
    return buffer;
}

const layer = (cells, colour, separated = false) => ({ buffer: cellsToBuffer(cells), colour, separated });
const rowOf = (...layers) => layersToTeletextG1Rows(layers, layers[0].buffer.length / 3)[0];

const F = '\x7f';    // all 6 pixels lit
const TL = '\x21';   // top-left pixel lit
const RED = '\x11', GREEN = '\x12', BLACK = '\x10', WHITE = '\x17';
const CONTIGUOUS = '\x19', SEPARATED = '\x1a', NEW_BACKGROUND = '\x1d';

test('one layer gives the same rows as getTeletextG1Rows', t => {
    const width = 20, buffer = new Uint8Array(width * 9);
    for (let i = 0; i < buffer.length; i++) buffer[i] = (i * 7919) % 256;
    const expected = new ImageToSextants(buffer, width).getTeletextG1Rows({ foreground: 'yellow', background: 'blue' });
    t.deepEqual(layersToTeletextG1Rows([{ buffer, colour: 'yellow' }], width, { background: 'blue' }), expected);

    const separated = new ImageToSextants(buffer, width).getTeletextG1Rows({ foreground: 'white' }).map(r => SEPARATED + r);
    t.deepEqual(layersToTeletextG1Rows([{ buffer, colour: 'white', separated: true }], width), separated);
});

test('upper layer in the middle of a lower one: the gaps are in the lower layer', t => {
    const row = rowOf(layer('...XXX....', 'red'), layer('XXXXXXXXXX', 'green'));
    t.is(row, GREEN + F + F + RED + F + F + F + GREEN + F + F + F);
});

test('empty cells take the attributes, so nothing is lost', t => {
    const row = rowOf(layer('....XX....', 'red'), layer('XX......XX', 'green'));
    t.is(row, GREEN + F + F + ' ' + RED + F + F + ' ' + GREEN + F + F);
});

test('the upper layer takes the whole cell', t => {
    const row = rowOf(layer('.o.', 'red'), layer('XXX', 'green'));
    // cell 1 shows only the red pixel (its green pixels are dropped); the codes take the green cells either side
    t.is(row, GREEN + RED + TL + GREEN);
});

test('lower layer before the upper one at the row start gives its first cell to the code', t => {
    const row = rowOf(layer('.XX', 'red'), layer('X..', 'green'));
    t.is(row, GREEN + RED + F + F);
});

test('a change of colour and pixel type takes two cells', t => {
    const row = rowOf(layer('...XX', 'red', true), layer('XXXXX', 'green'));
    t.is(row, CONTIGUOUS + GREEN + F + RED + SEPARATED + F + F);
});

test('every row starts with the same number of attribute cells', t => {
    const width = 6, buffer = () => new Uint8Array(width * 6);
    const top = buffer(), bottom = buffer();
    top.fill(255, 0, width * 3);               // row 0: top layer (separated)
    bottom.fill(255, width * 3);               // row 1: bottom layer (contiguous)
    const layers = [{ buffer: top, colour: 'red', separated: true }, { buffer: bottom, colour: 'green' }];
    const rows = layersToTeletextG1Rows(layers, width, { background: 'blue' });
    t.deepEqual(rows, [
        SEPARATED + '\x14' + NEW_BACKGROUND + RED + F + F + F,
        CONTIGUOUS + '\x14' + NEW_BACKGROUND + GREEN + F + F + F,
    ]);
    t.is(leadingCells(layers, { background: 'blue' }), 4);
});

test('a transparent layer is not drawn and hides nothing', t => {
    t.is(rowOf(layer('XXX', 'transparent'), layer('X.X', 'green')), GREEN + F + ' ' + F);
});

test('black is a colour', t => {
    t.is(rowOf(layer('.X.', 'black'), layer('XXX', 'white')), WHITE + BLACK + F + WHITE);
});

test('leadingCells', t => {
    const plain = { colour: 'red' }, separated = { colour: 'green', separated: true }, hidden = { colour: 'transparent', separated: true };
    t.is(leadingCells([plain]), 1);
    t.is(leadingCells([plain], { background: 'black' }), 1);
    t.is(leadingCells([plain], { background: 'red' }), 3);
    t.is(leadingCells([plain, separated]), 2);
    t.is(leadingCells([plain, hidden]), 1);
});

test('bad layers', t => {
    t.throws(() => layersToTeletextG1Rows([layer('X', 'pink')], 2), { message: /E123/ });
    t.throws(() => layersToTeletextG1Rows([layer('X', 'red'), layer('XX', 'red')], 2), { message: /E124/ });
    t.throws(() => layersToTeletextG1Rows(new Array(9).fill(layer('X', 'red')), 2), { message: /E121/ });
    t.throws(() => layersToTeletextG1Rows([layer('X', 'red')], 2, { background: 'pink' }), { message: /E127/ });
});
