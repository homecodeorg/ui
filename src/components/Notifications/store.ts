import { createStore } from 'justorm/react';
import Time from 'uilib/tools/time';

import { spliceWhere } from 'uilib/tools/array';
import { generateUID } from 'uilib/tools/uid';
import C from './Notifications.constants.json';
import { ItemParams } from './Notifications.types';

const SHOW_TIME = 5000;

type ID = string;

function normalizeContent(content: ItemParams['content']) {
  if (content == null) return content;
  if (typeof content === 'string' || typeof content === 'function') {
    return content;
  }

  // justorm proxies nested objects; React elements break on internal _store.
  return () => content;
}

const STORE = createStore('notifications', {
  items: [] as ID[],
  autoHide: [] as ID[],
  data: {},
  paused: false,
  show(data: ItemParams) {
    const id = generateUID();
    const { content, ...rest } = data;

    this.items.push(id);
    this.data[id] = {
      ...rest,
      content: normalizeContent(content),
      createdAt: Date.now(),
    };

    Time.after(C.ANIMATION_DURATION, () => (this.data[id].visible = true));

    if (data.autoHide !== false) {
      this.autoHide.push(id);
      startWorker();
    }

    return id;
  },
  pause() {
    this.paused = true;
    this.pausedAt = Date.now();
  },
  unpause() {
    const pauseTime = Date.now() - this.pausedAt;

    this.autoHide.forEach(id => {
      this.data[id].createdAt += pauseTime;
    });

    this.paused = false;
    startWorker();
  },
  close(id) {
    this.data[id].visible = false;
    Time.after(C.ANIMATION_DURATION, () => this.remove(id));
  },
  remove(id) {
    spliceWhere(this.autoHide, id);
    spliceWhere(this.items, id);
    delete this.data[id];
  },
});

// Worker: runs only while some notification waits to auto-hide, so an idle
// page has no timer running.
let stopWorker: (() => void) | null = null;

function startWorker() {
  if (!stopWorker) stopWorker = Time.every(50, tick);
}

function tick() {
  const { paused, autoHide, data } = STORE;

  if (paused || autoHide.length === 0) {
    stopWorker?.();
    stopWorker = null;
    return;
  }

  const id = autoHide[0]; // TODO: move trough all autoHide until some will !readyToHide
  const item = data[id];
  const readyToHide = Date.now() - item.createdAt > SHOW_TIME;

  if (item.visible && readyToHide) {
    item.visible = false;
    Time.after(C.ANIMATION_DURATION, () => STORE.remove(id));
  }
}

export default STORE;
export type NotificationsStore = typeof STORE;
