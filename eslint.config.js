// SPDX-FileCopyrightText: © 2026 Rob Hardy
// SPDX-License-Identifier: GPL-2.0-or-later

import js from "@eslint/js";
import globals from "globals";
import { defineConfig } from "eslint/config";

export default defineConfig([
  {
    files: ["**/*.js"],
    plugins: { js },
    extends: ["js/recommended"],
    rules: {
      "complexity": ["warn", 10]
    },
    languageOptions: {
      globals: globals.node
    }
  },
]);
