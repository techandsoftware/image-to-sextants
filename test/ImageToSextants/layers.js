// SPDX-FileCopyrightText: 2026 Rob Hardy
// SPDX-License-Identifier: GPL-2.0-or-later

import test from 'node:test';
import assert from 'node:assert/strict';

import { ImageToSextants, layersToTeletextG1Rows, countLeadingAttributeCells } from '../../src/ImageToSextants.js';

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
const RED = '\x11', GREEN = '\x12', YELLOW = '\x13', CYAN = '\x16', BLACK = '\x10';
const CONTIGUOUS = '\x19', SEPARATED = '\x1a', NEW_BACKGROUND = '\x1d';

test('one layer gives the same rows as getTeletextG1Rows', () => {
    const width = 20, buffer = new Uint8Array(width * 9);
    for (let i = 0; i < buffer.length; i++) buffer[i] = (i * 7919) % 256;
    const expected = new ImageToSextants(buffer, width).getTeletextG1Rows({ foreground: 'yellow', background: 'blue' });
    assert.deepEqual(layersToTeletextG1Rows([{ buffer, colour: 'yellow' }], width, { background: 'blue' }), expected);

    const separated = new ImageToSextants(buffer, width).getTeletextG1Rows({ foreground: 'white' }).map(r => SEPARATED + r);
    assert.deepEqual(layersToTeletextG1Rows([{ buffer, colour: 'white', separated: true }], width), separated);
});

test('upper layer in the middle of a lower one: the gaps are in the lower layer', () => {
    const row = rowOf(layer('...XXX....', 'red'), layer('XXXXXXXXXX', 'green'));
    assert.equal(row, GREEN + F + F + RED + F + F + F + GREEN + F + F + F);
});

test('empty cells take the attributes, so nothing is lost', () => {
    const row = rowOf(layer('....XX....', 'red'), layer('XX......XX', 'green'));
    assert.equal(row, GREEN + F + F + ' ' + RED + F + F + ' ' + GREEN + F + F);
});

test('the upper layer takes the whole cell', () => {
    const row = rowOf(layer('.o.', 'red'), layer('XXX', 'green'));
    // cell 1 shows only the red pixel (its green pixels are dropped); the green cells either
    // side are too short to show anything once the attributes take them
    assert.equal(row, RED + ' ' + TL + ' ');
});

test('a lower layer at the row start too short to show is dropped, and the row starts in the upper colour', () => {
    const row = rowOf(layer('.XX', 'red'), layer('X..', 'green'));
    assert.equal(row, RED + ' ' + F + F);
});

test('layers drawn the same way share a cell', () => {
    const top = { buffer: new Uint8Array([255, 0, 0, 0, 0, 0]), colour: 'red' };      // top-left pixel
    const lower = { buffer: new Uint8Array([0, 255, 0, 0, 0, 0]), colour: 'red' };    // top-right pixel
    assert.equal(layersToTeletextG1Rows([top, lower], 2)[0], RED + '\x23');
    assert.equal(layersToTeletextG1Rows([top, { ...lower, colour: 'green' }], 2)[0], RED + TL);   // different colour: dropped
});

test('a lower layer one cell wide between upper cells is dropped, not the upper cells', () => {
    assert.equal(rowOf(layer('XX.XX', 'yellow'), layer('..X..', 'cyan')), YELLOW + F + F + ' ' + F + F);
});

test('a lower run must leave room for the attributes either side to show anything', () => {
    assert.equal(rowOf(layer('XX..XX', 'yellow'), layer('..XX..', 'cyan')), YELLOW + F + F + ' ' + ' ' + F + F);
    assert.equal(rowOf(layer('XX...XX', 'yellow'), layer('..XXX..', 'cyan')), YELLOW + F + F + CYAN + F + YELLOW + F + F);
});

test('an upper layer never loses cells to a lower one', () => {
    let seed = 1;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const colours = ['red', 'green', 'yellow', 'blue'];
    for (let n = 0; n < 300; n++) {
        const cells = k => Array.from({ length: 12 }, () => random() < k ? 'X' : '.').join('');
        const top = cells(0.4);
        const layers = [layer(top, colours[n % 4], random() < 0.5), layer(cells(0.6), colours[(n + 1) % 4], random() < 0.5), layer(cells(0.8), colours[(n + 2) % 4])];
        const lead = layersToTeletextG1Rows(layers, 24)[0].length - 12;
        const row = layersToTeletextG1Rows(layers, 24)[0].slice(lead);
        [...top].forEach((cell, c) => { if (cell == 'X' && row[c] != F) assert.fail(`layer 1 lost cell ${c}: ${top} -> ${JSON.stringify(row)}`); });
    }
});

test('a change of colour and pixel type takes two cells', () => {
    const row = rowOf(layer('...XX', 'red', true), layer('XXXXX', 'green'));
    assert.equal(row, CONTIGUOUS + GREEN + F + RED + SEPARATED + F + F);
});

test('every row starts with the same number of attribute cells', () => {
    const width = 6, buffer = () => new Uint8Array(width * 6);
    const top = buffer(), bottom = buffer();
    top.fill(255, 0, width * 3);               // row 0: top layer (separated)
    bottom.fill(255, width * 3);               // row 1: bottom layer (contiguous)
    const layers = [{ buffer: top, colour: 'red', separated: true }, { buffer: bottom, colour: 'green' }];
    const rows = layersToTeletextG1Rows(layers, width, { background: 'blue' });
    assert.deepEqual(rows, [
        SEPARATED + '\x14' + NEW_BACKGROUND + RED + F + F + F,
        CONTIGUOUS + '\x14' + NEW_BACKGROUND + GREEN + F + F + F,
    ]);
    assert.equal(countLeadingAttributeCells(layers, { background: 'blue' }), 4);
});

test('making a separated layer transparent keeps the row start the same', () => {
    assert.equal(rowOf(layer('X.X', 'red'), layer('.X.', 'green', true)), CONTIGUOUS + RED + F + ' ' + F);
    assert.equal(rowOf(layer('X.X', 'red'), layer('.X.', 'transparent', true)), CONTIGUOUS + RED + F + ' ' + F);
});

test('all layers transparent: empty rows', () => {
    assert.deepEqual(layersToTeletextG1Rows([layer('XX', 'transparent'), layer('XX', 'transparent')], 4, { background: 'blue' }),
        ['\x14' + NEW_BACKGROUND + '\x17' + '  ']);
});

test('a transparent layer is not drawn and hides nothing', () => {
    assert.equal(rowOf(layer('XXX', 'transparent'), layer('X.X', 'green')), GREEN + F + ' ' + F);
});

test('black is a colour', () => {
    assert.equal(rowOf(layer('.X.', 'black'), layer('XXX', 'white')), BLACK + ' ' + F + ' ');
});

test('countLeadingAttributeCells', () => {
    const plain = { colour: 'red' }, separated = { colour: 'green', separated: true }, hidden = { colour: 'transparent', separated: true };
    assert.equal(countLeadingAttributeCells([plain]), 1);
    assert.equal(countLeadingAttributeCells([plain], { background: 'black' }), 1);
    assert.equal(countLeadingAttributeCells([plain], { background: 'red' }), 3);
    assert.equal(countLeadingAttributeCells([plain, separated]), 2);
    assert.equal(countLeadingAttributeCells([plain, hidden]), 2);   // a transparent separated layer still counts, so the layout doesn't move
});

test('bad layers', () => {
    assert.throws(() => layersToTeletextG1Rows([layer('X', 'pink')], 2), { message: /E144/ });
    assert.throws(() => layersToTeletextG1Rows([layer('X', 'red'), layer('XX', 'red')], 2), { message: /E145/ });
    assert.throws(() => layersToTeletextG1Rows(new Array(9).fill(layer('X', 'red')), 2), { message: /E142/ });
    assert.throws(() => layersToTeletextG1Rows([layer('X', 'red')], 2, { background: 'pink' }), { message: /E148/ });
});
