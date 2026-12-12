import React from 'react'

/**
 * A page plugin that can also live in a window of its own. The page is the
 * same in both places: the `standalone` block of the manifest only tells
 * the product which page to open, under which name and icon. Draw it so it
 * holds at the `minSize` the manifest declares.
 * @param {import('@timon-ai/sdk').ClientContext} ctx
 */
export function apply(ctx) {
  function ExampleApp() {
    return React.createElement(
      'main',
      { style: { padding: 24 } },
      React.createElement('h1', null, 'Example app'),
      React.createElement('p', null, 'Install me as an app to open me in a window of my own.'),
    )
  }

  return ctx.slots.register({ slot: 'page', key: '/example-app' }, ExampleApp)
}
