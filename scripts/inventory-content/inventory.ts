#!/usr/bin/env node
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ContentInventoryError,
  DEFAULT_CONFIG_PATH,
  runInventory,
} from "../../src/content/index.ts";

