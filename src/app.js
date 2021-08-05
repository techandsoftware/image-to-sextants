import sharp from 'sharp';

import { ImageToSextants } from './ImageToSextants.js';

async function go(filename) {
    try {
        const raw = await sharp(filename)
            .toColourspace('b-w')
            // .resize(37*2)
            .raw().toBuffer({ resolveWithObject: true });
        const sextants = new ImageToSextants(raw.data, raw.info.width);
        console.log(sextants.html);
    } catch (e) {
        console.error(e);
        process.exitCode = 42;
    }
}

go(process.argv[2]);

// TODO load bytes onto page
