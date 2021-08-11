// SPDX-FileCopyrightText: 2021 Tech and Software Ltd.
// SPDX-License-Identifier: GPL-2.0-or-later

import sharp from 'sharp';
import { ImageToSextants } from '../ImageToSextants.js';

// This outputs HTML containing the image mapped to unicode sextants
async function go(filename) {
    try {
        const png = await sharp(filename)
            .resize(130, undefined, {
                fit: 'cover',
                position: 'entropy'
            })
            .normalise()
            .png({
                dither: 1.0,
                quality: 0
            })
            .toBuffer();

        const raw = await sharp(png)
            .toColourspace('b-w')
            .normalise()
            .raw().toBuffer({ resolveWithObject: true });

        const sextants = new ImageToSextants(raw.data, raw.info.width);
        console.log(sextants.html);
    } catch (e) {
        console.error(e);
        process.exitCode = 42;
    }
}


if (!process.argv[2]) {
    console.error("Missing filename.\nUsage: node --experimental-json-modules imagetounicode.js filename");
    process.exitCode = 1;
} else {
    go(process.argv[2]);
}
