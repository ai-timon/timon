import { createElement, Fragment } from 'react';
import { PhoneBarItem } from '@timon/ui';
import type { WidgetProps } from '@timon/system';
import { NotificationBell } from './notification-bell.js';
import { NotificationsWidget } from './notifications-widget.js';
import { Scope } from './scope.js';

/** The bell, shaped by its zone. In a compact zone — the top bar's line or a
 *  sidebar — it is the button and its badge, the list opening on click: under
 *  it on the line, next to it in a column. In a wide zone (cockpit, chat
 *  column) it is the list as a card. Both forms read the same feed hook, so
 *  the badge, the list and the kind filters of the account stay one state. */
export function BellWidget({ orientation, compact, handle, ...props }: WidgetProps) {
  if (compact) {
    // The host lays the zone out (a line, or a column of icons): the grip and
    // the cross follow the bell in that direction. On a phone the other widgets
    // of the top bar wait in the menu; the bell stays on the bar, painted
    // outside the card, so inside the reach of the package's styles.
    return (
      <>
        <PhoneBarItem>
          <Scope><span className="flex shrink-0 items-center self-center"><NotificationBell placement={orientation === 'horizontal' ? 'below' : 'beside'} /></span></Scope>
        </PhoneBarItem>
        {handle}
      </>
    );
  }
  return <NotificationsWidget handle={handle} {...props} />;
}
