import sharp from 'sharp';

import { TeletextBytes } from './TeletextBytes.js';
import g2_block_mosaic_to_unicode_legacy_computing from './g2_block_mosaic_to_unicode_legacy_computing.json'; 

async function getTeletextG2Rows(filename) {
    const png = await sharp(filename)
        .toColourspace('b-w')
        .raw().toBuffer({ resolveWithObject: true });
    // console.warn('bytes:', png.data.length);
    // console.warn(png.info);
    const teletextData = png2teletext(png.data, png.info.width); // expects 4 channel input
    const tdat = new TeletextBytes(png.info.width / 2, teletextData);
    return tdat.rows;
}


async function go(filename) {
    try {
        const rows = await getTeletextG2Rows(filename);
        console.log(rows[0]);
        process.exit();
        console.log(`
<!DOCTYPE html>
<style>
    body {
        background-color: black;
        color: white;
        font-family: Unscii;
    }
    @font-face {
        font-family: 'Unscii';
        src: url('fonts/unscii-16.woff') format('woff'), 
        url('fonts/unscii-16.ttf') format('truetype'),
        url('fonts/unscii-16.otf') format('opentype');
        unicode-range: U+0000-00FF, U+2022, U+2500, U+2502, U+250C, U+2510, U+2514, U+2518, U+251C, U+251D, U+2524, U+2525, U+252C, U+252F, U+2534, U+2537, U+253C, U+253F, U+2588, U+258C, U+2590, U+2592, U+25CB, U+25CF, U+25E2-25E5, U+2B60-2B63, U+E0C0-E0FF, U+1FB00-1FB70, U+1FB75, U+1FBA0-1FBA7;
        -webkit-font-smoothing: none;
        font-smooth: never;
    }
</style>
<pre style="font-family: Unscii">`);

        rows.forEach(row => {
            const mappedRow = [...row].map(c => g2_block_mosaic_to_unicode_legacy_computing[c]);
            console.log(mappedRow.join(''));
        })

        console.log('\n</pre>');
    } catch (e) {
        console.error(e);
        process.exitCode = 42;
    }
}

go(process.argv[2]);

// TODO load bytes onto page
