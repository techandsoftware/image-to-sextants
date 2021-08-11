<!-- SPDX-FileCopyrightText: 2021 Tech and Software Ltd. -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->

Install dependencies:
 `npm install sharp`
 
Run these examples with `node --experimental-json-modules`

```
// First download unscii-8.otf from http://viznut.fi/unscii/ and put it in fonts

// Then try these and view page.html in your browser
node --experimental-json-modules imagetounicode.js ../../test/zebra.png > page.html

node --experimental-json-modules imagetounicode.js ../../test/cat.jpg > page.html
```
