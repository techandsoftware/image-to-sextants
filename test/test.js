import test from 'ava';

import { ImageToBlockMosaic } from '../src/TeletextBytes.js';

test('get sextant from 2 x 3 image', t => {
    const buffer = Buffer.from("\x00\x01\x02\x03\x04\x05");
    const subject = new ImageToBlockMosaic(buffer, 2);

    const result = subject.getSextant(0, 0);
    t.deepEqual(result, [0x0, 0x1, 0x2, 0x3, 0x4, 0x5]);
});

test('get sextant from 4 x 6 image', t => {
    const buffer = Buffer.from("\x00\x01\x02\x03" +
                               "\x04\x05\x06\x07" +
                               "\x08\x09\x10\x11" +
                               "\x12\x13\x14\x15" +
                               "\x16\x17\x18\x19" +
                               "\x20\x21\x22\x23");

    const subject = new ImageToBlockMosaic(buffer, 4);

    const result = subject.getSextant(1, 1);
    t.deepEqual(result, [0x14, 0x15, 0x18, 0x19, 0x22, 0x23]);
});

test('get sextant from 1 x 1 image', t => {
    const buffer = Buffer.from("\x11");
    const subject = new ImageToBlockMosaic(buffer, 1);

    const result = subject.getSextant(0, 0);
    t.deepEqual(result, [0x11, 0, 0, 0, 0, 0]);
});

test('sextant out of range', t => {
    let buffer = Buffer.from("\x11");
    let subject = new ImageToBlockMosaic(buffer, 1);

    t.throws(() => {
        subject.getSextant(1, 1);
    });

    buffer = Buffer.from("\x00\x01\x02\x03");
    subject = new ImageToBlockMosaic(buffer, 1);

    t.throws(() => {
        subject.getSextant(2, 0);
    });
});

test('bad width', t => {
    const buffer = Buffer.from("\x00\x01\x02");

    t.throws(() => {
        new ImageToBlockMosaic(buffer, 2);
    }, undefined, 'exception not thrown by constructor with bad width');
});

test('sextant converted to value', t => {
    let buffer = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    let subject = new ImageToBlockMosaic(buffer, 2);
    let value = subject.getValueFromSextant(0, 0);
    t.is(value, 0b000000);

    buffer = Buffer.from([0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
    subject = new ImageToBlockMosaic(buffer, 2);
    value = subject.getValueFromSextant(0, 0);
    t.is(value, 0b111111);

    buffer = Buffer.from([0x00, 0xff, 0xff, 0x00, 0x00, 0xff]);
    subject = new ImageToBlockMosaic(buffer, 2);
    value = subject.getValueFromSextant(0, 0);
    t.is(value, 0b100110);
});


test('sextant mapped to G2 mosaic byte', t => {
    // ..
    // .. is space
    // .. 
    let buffer = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    let subject = new ImageToBlockMosaic(buffer, 2);

    let result = subject.getG2CharFromSextant(0, 0);
    t.is(result, ' ');

    // XX
    // XX is character 0x3f (? in ascii)
    // X.
    buffer = Buffer.from([0xff, 0xff, 0xff, 0xff, 0xff, 0x00]);
    subject = new ImageToBlockMosaic(buffer, 2);

    result = subject.getG2CharFromSextant(0, 0);
    t.is(result, '\x3f');

    // ..
    // .. is character 0x60 (` in ascii)
    // .X
    buffer = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x00, 0xff]);
    subject = new ImageToBlockMosaic(buffer, 2);

    result = subject.getG2CharFromSextant(0, 0);
    t.is(result, '\x60');

    // XX
    // XX is character 0x7f (delete control code in ascii)
    // XX
    buffer = Buffer.from([0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
    subject = new ImageToBlockMosaic(buffer, 2);

    result = subject.getG2CharFromSextant(0, 0);
    t.is(result, '\x7f');
});
