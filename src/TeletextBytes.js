export class ImageToBlockMosaic {
    // buffer is 1-channel raw image
    constructor(buffer, width) {
        this._buffer = buffer;
        this._widthPx = width;
        this._heightPx = buffer.length / width;
        
        if (!Number.isInteger(width))
            throw new Error('ImageToBlockMosaic: width should be integer');
        if (!Number.isInteger(this._heightPx))
            throw new Error(`ImageToBlockMosaic: bad width ${width} for buffer length ${buffer.length}`);
    }

    getCell(col, row) {
        const xIdx = col * 2,
              yIdx = row * this._widthPx * 3,
              rootIndex = yIdx + xIdx;

        if (rootIndex > this._buffer.length)
            throw new Error(`getCell: bad col, row: ${col}, ${row}`);

        const result = [
            this._buffer[rootIndex],
            this._buffer[rootIndex + 1],
            this._buffer[rootIndex + this._widthPx],
            this._buffer[rootIndex + this._widthPx + 1],
            this._buffer[rootIndex + this._widthPx * 2],
            this._buffer[rootIndex + this._widthPx * 2 + 1]
        ];
        return result.map(p => p ?? 0);
    }

    getG2CharFromCell(col, row) {
        const pixels = this.getCell(col, row);
        return '\x42';
    }
}


export class TeletextBytes {

    constructor(numCols, array) {
        if (!Number.isInteger(numCols))
            throw new Error(`TeletextBytes numCols not integer: ${numCols}`);

        this._numCols = numCols;
        this._numRows = Math.floor(array.length / numCols);

        this._data = [...array].map(b => {
            if (b > 127) String.fromCharCode(0);
            else return String.fromCharCode(b)
        });
    }

    getRow(row) {
        const rowIndex = row * this._numCols;
        return this._data.slice(rowIndex, rowIndex + this._numCols);
    }

    get rows() {
        const rows = [];
        for (let r = 0; r < this._numRows; r++) {
            rows.push(this.getRow(r));
        }
        return rows;
    }
}
