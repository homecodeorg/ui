const instances: MockObserver[] = [];

class MockObserver {
  cb: (...args: any[]) => void;
  targets = new Set<Element>();
  constructor(cb) {
    this.cb = cb;
    instances.push(this);
  }
  observe(el: Element) {
    this.targets.add(el);
  }
  unobserve(el: Element) {
    this.targets.delete(el);
  }
  disconnect() {
    this.targets.clear();
  }
  fire() {
    this.targets.forEach(target => this.cb([{ target }], this));
  }
}

(window as any).ResizeObserver = MockObserver;

// Required after the mock: the helper picks native observers on load.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const resizeObserver = require('./resizeObserver');

describe('resizeObserver (native)', () => {
  beforeEach(() => {
    instances.length = 0;
  });

  test('unobserve with the element disconnects its observer', () => {
    const el = document.createElement('div');
    const cb = jest.fn();

    resizeObserver.observe(el, cb);
    expect(instances).toHaveLength(1);
    instances[0].fire();
    expect(cb).toHaveBeenCalledTimes(1);

    resizeObserver.unobserve(el, cb);
    expect(instances[0].targets.size).toBe(0);
  });

  test('several listeners share one observer; the last one disconnects it', () => {
    const el = document.createElement('div');
    const a = jest.fn();
    const b = jest.fn();

    resizeObserver.observe(el, a);
    resizeObserver.observe(el, b);
    expect(instances).toHaveLength(1);

    resizeObserver.unobserve(el, a);
    instances[0].fire();
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);

    resizeObserver.unobserve(el, b);
    expect(instances[0].targets.size).toBe(0);

    // Observing again starts fresh.
    resizeObserver.observe(el, a);
    expect(instances).toHaveLength(2);
  });

  test('unobserve without a listener removes all; null is ignored', () => {
    const el = document.createElement('div');

    resizeObserver.observe(el, jest.fn());
    resizeObserver.observe(el, jest.fn());
    resizeObserver.unobserve(el);
    expect(instances[0].targets.size).toBe(0);
    expect(() => resizeObserver.unobserve(null)).not.toThrow();
  });
});
