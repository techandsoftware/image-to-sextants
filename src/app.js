import sharp from 'sharp';
import fs from 'fs/promises';

import { ImageToSextants } from './ImageToSextants.js';

async function go(filename) {
    try {
        const meta = await sharp(filename).metadata();
        const resized = await sharp(filename)
            .resize(Math.round(meta.width * (8/9)), meta.height, {
                fit: 'fill'
            }).toBuffer();

        const png = await sharp(resized)
            .resize(39*2, 75, {
                fit: 'cover',
                position: 'entropy'
            })
            .flatten({
                background: '#000000'
            })
            // .normalise()
            .png({
                dither: 1.0,
                quality: 0
            })
            .toBuffer();

        await fs.writeFile('output.png', png);
        
        const raw = await sharp(png)
            .toColourspace('b-w')
            .normalise()
            .raw().toBuffer({ resolveWithObject: true });

        await fs.writeFile('output.raw', raw.data);

        const sextants = new ImageToSextants(raw.data, raw.info.width);
        const json = {};
        json.data = sextants.getTeletextG1Rows({
            foreground: 'cyan',
            // todo fix crash when no object passed in
        });
        await fs.writeFile('teletext.json', JSON.stringify(json));
        // await fs.writeFile('page.html', sextants.html);
    } catch (e) {
        console.error(e);
        process.exitCode = 42;
    }
}

go(process.argv[2]);
