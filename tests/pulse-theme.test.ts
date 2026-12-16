import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolvePulseTheme} from '../site-next/src/pages/pulse/theme.ts';

test('Pulse defaults to light without a valid saved preference, independent of OS theme',()=>{
  for(const stored of [null,'','system','invalid','DARK'])assert.equal(resolvePulseTheme(stored),'light');
});

test('Pulse respects explicit saved light and dark preferences',()=>{
  assert.equal(resolvePulseTheme('light'),'light');
  assert.equal(resolvePulseTheme('dark'),'dark');
});
