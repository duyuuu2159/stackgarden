#!/usr/bin/env node
// Self-contained CPU workload; run under Node's --cpu-prof flag to try real inputs.
'use strict';
const size = 512;
function scanLine(y, buffer) {
  for (let x = 0; x < size; x++) {
    const q = Math.cos(x / 8) + Math.sin(y / 32);
    buffer[size*y+x] = (128 + q * 62) | 0;
  }
}
function shadeTile(buffer) {
  let total=0;
  for (let i=0;i<buffer.length;i++) total += Math.sqrt(buffer[i]);
  return total;
}
function paint() {
  const buffer = new Uint8Array(size * size);
  let result = 0;
  for (let frame = 0; frame < 44; frame++) {
    for (let y = 0; y < size; y++) scanLine(y, buffer);
    result += shadeTile(buffer);
    if (process.argv.includes('--extra')) result += shadeTile(buffer);
  }
  return result;
}
console.log(paint().toFixed(3));
