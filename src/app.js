import sharp from 'sharp';
import fs from 'fs/promises';

import { ImageToSextants } from './ImageToSextants.js';

async function go(filename) {
    try {
        const png = await sharp(filename)
            .resize(100)
            .png({
                colours: 2,
                dither: 1.0,
                quality: 0
            })
            .toBuffer();
        
        const raw = await sharp(png)
            .toColourspace('b-w')
            .normalise()
            .raw().toBuffer({ resolveWithObject: true });

        const sextants = new ImageToSextants(raw.data, raw.info.width);
        await fs.writeFile('page.html', sextants.html)
    } catch (e) {
        console.error(e);
        process.exitCode = 42;
    }
}

go(process.argv[2]);
