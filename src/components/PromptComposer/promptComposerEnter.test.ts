import { promptComposerEnterAction } from './promptComposerEnter';

const base = {
  shiftKey: false,
  modKey: false,
  allowEnterSubmit: true,
  suggestionOpen: false,
  multiline: false,
};

describe('promptComposerEnterAction', () => {
  it('Cmd/Ctrl+Enter always submits', () => {
    for (const multiline of [false, true]) {
      for (const allowEnterSubmit of [false, true]) {
        for (const suggestionOpen of [false, true]) {
          expect(
            promptComposerEnterAction({
              ...base,
              modKey: true,
              multiline,
              allowEnterSubmit,
              suggestionOpen,
            })
          ).toBe('submit');
        }
      }
    }
  });

  it('plain Enter submits a single line only', () => {
    expect(promptComposerEnterAction(base)).toBe('submit');
    expect(promptComposerEnterAction({ ...base, multiline: true })).toBe('pass');
    expect(
      promptComposerEnterAction({ ...base, allowEnterSubmit: false })
    ).toBe('pass');
    expect(promptComposerEnterAction({ ...base, suggestionOpen: true })).toBe(
      'pass'
    );
  });

  it('Shift+Enter never submits', () => {
    expect(promptComposerEnterAction({ ...base, shiftKey: true })).toBe('pass');
    expect(
      promptComposerEnterAction({ ...base, shiftKey: true, modKey: true })
    ).toBe('pass');
  });
});
