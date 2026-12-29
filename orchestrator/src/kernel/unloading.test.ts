/** A stop that runs out of time names the plugins whose disposers never settled. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Context } from '@deepseek-ai/cordis';
import { watchUnloading } from './unloading.js';

test('a plugin stuck in its disposer is named, a released one is not', async () => {
  const ctx = new Context();
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await ctx.plugin({ name: 'stuck-plugin', apply: (c: Context) => { c.effect(() => () => held); } });
  await ctx.plugin({ name: 'quick-plugin', apply: (c: Context) => { c.effect(() => () => {}); } });
  const unreleased = watchUnloading(ctx);
  assert.deepEqual(unreleased(), []);

  const disposed = ctx.fiber.dispose();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(unreleased(), ['stuck-plugin']);
  release();
  await disposed;
  assert.deepEqual(unreleased(), []);
});
