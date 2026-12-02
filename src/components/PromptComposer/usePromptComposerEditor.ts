import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { type AnyExtension, type Editor } from '@tiptap/core';
import { Placeholder } from '@tiptap/extensions';
import { useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';

import S from './PromptComposer.styl';
import { promptComposerPlaceholder } from './promptComposerPlaceholder';
import {
  createPromptBlocksExtension,
  isInPromptBlock,
  promptBlocksDoc,
} from '../../tiptap/prompt-blocks';
import { createInlineCodeHighlightExtension } from '../../tiptap/inline-code';
import {
  NonInclusiveLink,
  createLinkHighlightExtension,
} from '../../tiptap/link-highlight';
import {
  DEFAULT_CHAT_SLASH_ITEMS,
  createSlashMentionExtension,
} from '../../tiptap/slash-mention';
import type {
  PromptMentionConfig,
  SlashCommandItem,
  SlashGetItems,
  SlashOnItemCommand,
  SlashSuggestionPlacement,
} from '../../tiptap/slash-mention';
import {
  promptComposerSafeEditorDom,
  safePromptComposerEditorText,
  syncPromptComposerHeight,
} from './PromptComposer.helpers';
import { promptComposerEnterAction } from './promptComposerEnter';
import { PROMPT_COMPOSER_EMPTY_DOC } from './promptComposerDoc';

export type UsePromptComposerEditorOptions = {
  disabled: boolean;
  placeholder?: string;
  slashCommandItems?: SlashCommandItem[];
  slashSuggestionPlacement?: SlashSuggestionPlacement;
  onSlashItemCommand?: SlashOnItemCommand;
  mentionConfigs?: PromptMentionConfig[];
  atMentionItems?: SlashCommandItem[];
  atMentionGetItems?: SlashGetItems;
  onAtItemCommand?: SlashOnItemCommand;
  prefillMessage?: string | null;
  attachmentsCount?: number;
  allowEnterSubmit: boolean;
  onSubmit?: (text: string, editor: Editor) => void;
  onChange?: (text: string, editor: Editor) => void;
};

export type UsePromptComposerEditorResult = {
  editor: Editor | null;
  text: string;
  trimmedText: string;
};

const PROMPT_COMPOSER_EMPTY_NODE_CLASS = 'promptComposerEmptyNode';

function buildMentionConfigs({
  slashCommandItems,
  onSlashItemCommand,
  mentionConfigs,
  atMentionItems,
  atMentionGetItems,
  onAtItemCommand,
}: {
  slashCommandItems?: SlashCommandItem[];
  onSlashItemCommand?: SlashOnItemCommand;
  mentionConfigs?: PromptMentionConfig[];
  atMentionItems?: SlashCommandItem[];
  atMentionGetItems?: SlashGetItems;
  onAtItemCommand?: SlashOnItemCommand;
}): PromptMentionConfig[] {
  const configs: PromptMentionConfig[] = [];

  const slashItems = slashCommandItems ?? DEFAULT_CHAT_SLASH_ITEMS;
  if (slashItems.length > 0) {
    configs.push({
      slashChar: '/',
      items: slashItems,
      onItemCommand: onSlashItemCommand,
    });
  }

  if (mentionConfigs?.length) {
    configs.push(...mentionConfigs);
  }

  if (atMentionGetItems || (atMentionItems && atMentionItems.length > 0)) {
    configs.push({
      slashChar: '@',
      items: atMentionItems,
      getItems: atMentionGetItems,
      onItemCommand: onAtItemCommand,
    });
  }

  // Deduplicate by slashChar (first wins for `/` from slashCommandItems).
  const seen = new Set<string>();
  return configs.filter(cfg => {
    if (seen.has(cfg.slashChar)) return false;
    seen.add(cfg.slashChar);
    return true;
  });
}

export function usePromptComposerEditor({
  disabled,
  placeholder,
  slashCommandItems,
  slashSuggestionPlacement = 'above',
  onSlashItemCommand,
  mentionConfigs,
  atMentionItems,
  atMentionGetItems,
  onAtItemCommand,
  prefillMessage,
  attachmentsCount = 0,
  allowEnterSubmit,
  onSubmit,
  onChange,
}: UsePromptComposerEditorOptions): UsePromptComposerEditorResult {
  const suggestionOpenCountRef = useRef(0);
  const onSlashItemCommandRef = useRef(onSlashItemCommand);
  onSlashItemCommandRef.current = onSlashItemCommand;
  const onAtItemCommandRef = useRef(onAtItemCommand);
  onAtItemCommandRef.current = onAtItemCommand;
  const mentionConfigsRef = useRef(mentionConfigs);
  mentionConfigsRef.current = mentionConfigs;

  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const atMentionGetItemsRef = useRef(atMentionGetItems);
  atMentionGetItemsRef.current = atMentionGetItems;

  const editorRef = useRef<Editor | null>(null);

  const suggestionActiveUpdater = useCallback((active: boolean) => {
    suggestionOpenCountRef.current = Math.max(
      0,
      suggestionOpenCountRef.current + (active ? 1 : -1)
    );
  }, []);

  const slashItemsFingerprint = JSON.stringify(slashCommandItems ?? null);
  const atItemsFingerprint = JSON.stringify(atMentionItems ?? null);
  const mentionConfigsFingerprint = JSON.stringify(
    (mentionConfigs ?? []).map(c => ({
      slashChar: c.slashChar,
      items: c.items ?? null,
      hasGetItems: Boolean(c.getItems),
    }))
  );

  const resolvedMentionConfigs = useMemo(
    () =>
      buildMentionConfigs({
        slashCommandItems,
        onSlashItemCommand,
        mentionConfigs,
        atMentionItems,
        atMentionGetItems,
        onAtItemCommand,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fingerprint keys
    [
      slashItemsFingerprint,
      atItemsFingerprint,
      mentionConfigsFingerprint,
      Boolean(atMentionGetItems),
      Boolean(onSlashItemCommand),
      Boolean(onAtItemCommand),
    ]
  );

  const placeholderText = useMemo(() => {
    if (placeholder === undefined || placeholder === null) {
      return 'Type a message...';
    }
    const text = String(placeholder).trim();
    return text === '' ? 'Type a message...' : text;
  }, [placeholder]);

  const ariaLabelComposer = useMemo(() => {
    if (placeholder === undefined || placeholder === null) return 'Message';
    const text = String(placeholder).trim();
    return text === '' ? 'Message' : text;
  }, [placeholder]);

  const extensions = useMemo(() => {
    const exts: AnyExtension[] = [
      StarterKit.configure({
        heading: false,
        bulletList: false, // createPromptBlocksExtension brings its own
        orderedList: false,
        blockquote: { HTMLAttributes: { class: S.promptComposerQuote } },
        // The code mark drops the backticks from getText(); inline code is
        // shown by createInlineCodeHighlightExtension instead.
        code: false,
        codeBlock: false,
        horizontalRule: false,
        link: false,
      }),
      NonInclusiveLink,
      Placeholder.configure({
        placeholder: promptComposerPlaceholder(placeholderText),
        showOnlyWhenEditable: true,
        emptyNodeClass: S.promptComposerEmptyNode,
      }),
      createLinkHighlightExtension(S.promptComposerLink),
      createInlineCodeHighlightExtension({
        code: S.promptComposerCode,
        tick: S.promptComposerCodeTick,
      }),
      ...createPromptBlocksExtension({
        quoteClassName: S.promptComposerQuote,
        listClassName: S.promptComposerList,
      }),
    ];

    for (const cfg of resolvedMentionConfigs) {
      const slashChar = cfg.slashChar;
      exts.push(
        createSlashMentionExtension({
          items: cfg.items,
          getItems:
            slashChar === '@' && atMentionGetItemsRef.current
              ? query => atMentionGetItemsRef.current!(query)
              : cfg.getItems
                ? query => {
                    const latest = mentionConfigsRef.current?.find(
                      c => c.slashChar === slashChar
                    );
                    return (latest?.getItems ?? cfg.getItems)!(query);
                  }
                : undefined,
          slashChar,
          pluginKey: cfg.pluginKey,
          suggestionPlacement: slashSuggestionPlacement,
          onSuggestionUiActiveChange: suggestionActiveUpdater,
          onItemCommand: ctx => {
            if (slashChar === '/') {
              return onSlashItemCommandRef.current?.(ctx) === true;
            }
            if (slashChar === '@') {
              return onAtItemCommandRef.current?.(ctx) === true;
            }
            const latest = mentionConfigsRef.current?.find(
              c => c.slashChar === slashChar
            );
            return (latest?.onItemCommand ?? cfg.onItemCommand)?.(ctx) === true;
          },
        })
      );
    }

    return exts;
  }, [
    placeholderText,
    resolvedMentionConfigs,
    slashSuggestionPlacement,
    suggestionActiveUpdater,
  ]);

  const [text, setText] = useState('');

  const editorDomRef = useRef<HTMLElement | null>(null);
  const bindEditorDom = useCallback(({ editor }: { editor: Editor }) => {
    const nextText = safePromptComposerEditorText(editor);
    if (nextText == null) return;
    setText(nextText);
    queueMicrotask(() => {
      const dom = promptComposerSafeEditorDom(editor);
      if (!dom) return;
      editorDomRef.current = dom;
      syncPromptComposerHeight(dom, nextText);
    });
  }, []);

  const trimmedText = text.trim();

  const attachmentsCountRef = useRef(attachmentsCount);
  attachmentsCountRef.current = attachmentsCount;

  const allowEnterSubmitRef = useRef(allowEnterSubmit);
  allowEnterSubmitRef.current = allowEnterSubmit;

  const handleEditorKeyDown = useCallback(
    (_view: unknown, event: KeyboardEvent) => {
      if (event.key !== 'Enter') return false;

      const activeEditor = editorRef.current;
      if (!activeEditor) return false;

      const currentText = activeEditor.getText();
      const isModKey = event.metaKey || event.ctrlKey;
      const action = promptComposerEnterAction({
        shiftKey: event.shiftKey,
        modKey: isModKey,
        allowEnterSubmit: !!allowEnterSubmitRef.current,
        suggestionOpen: suggestionOpenCountRef.current > 0,
        // In a list or a quote being typed, Enter adds the next line.
        multiline:
          currentText.includes('\n') || isInPromptBlock(activeEditor.state),
      });
      if (action === 'pass') return false;

      if (!currentText.trim() && attachmentsCountRef.current === 0) {
        // Nothing to send. Cmd/Ctrl+Enter must still not fall through to the
        // editor's own Mod-Enter hard break.
        if (!isModKey) return false;
        event.preventDefault();
        return true;
      }

      event.preventDefault();
      onSubmitRef.current?.(currentText, activeEditor);
      return true;
    },
    []
  );

  const editor = useEditor(
    {
      extensions,
      content: PROMPT_COMPOSER_EMPTY_DOC,
      editable: !disabled,
      immediatelyRender: true,
      editorProps: {
        attributes: {
          spellcheck: 'true',
          'aria-label': ariaLabelComposer,
          class: S.promptComposerEditor,
        },
        handleKeyDown: handleEditorKeyDown,
      },
      onTransaction: ({ editor: activeEditor }) => {
        const nextText = safePromptComposerEditorText(activeEditor);
        if (nextText == null) return;
        const dom = promptComposerSafeEditorDom(activeEditor);
        if (dom) {
          syncPromptComposerHeight(dom, nextText);
        }
        setText(nextText);
        onChangeRef.current?.(nextText, activeEditor);
      },
      onCreate: bindEditorDom,
    },
    [extensions, bindEditorDom, ariaLabelComposer, handleEditorKeyDown]
  );

  editorRef.current = editor;

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
  }, [editor, disabled]);

  useEffect(() => {
    if (!editor) return;
    const bind = () => {
      editorDomRef.current = promptComposerSafeEditorDom(editor);
    };
    bind();
    let rafId: number | null = null;
    if (typeof window !== 'undefined') {
      rafId = window.requestAnimationFrame(bind);
    }
    return () => {
      if (rafId != null) cancelAnimationFrame(rafId);
    };
  }, [editor]);

  useEffect(() => {
    if (!editor || prefillMessage == null || editor.isDestroyed) return;

    const current = safePromptComposerEditorText(editor);
    if (current == null) return;

    const next = prefillMessage;
    if (current === next) return;
    // The app trims the prompt on blur, and a list or quote at the end always
    // has an empty line after it. Resetting for that would refocus the editor
    // and turn an empty last item into text.
    if (next !== '' && next === current.trim()) return;

    try {
      editor.commands.setContent(promptBlocksDoc(next));
    } catch {
      return;
    }

    const synced = safePromptComposerEditorText(editor);
    if (synced != null) setText(synced);

    queueMicrotask(() => {
      if (editor.isDestroyed) return;
      const dom = promptComposerSafeEditorDom(editor);
      const heightText = safePromptComposerEditorText(editor);
      if (dom && heightText != null) {
        syncPromptComposerHeight(dom, heightText);
      }
      if (!disabled && !editor.isDestroyed) {
        editor.chain().focus('end').run();
      }
    });
  }, [editor, prefillMessage, disabled]);

  useLayoutEffect(() => {
    if (!editor) return;
    const dom = promptComposerSafeEditorDom(editor);
    if (!dom) return;
    syncPromptComposerHeight(dom, text);
  }, [editor, text]);

  return {
    editor,
    text,
    trimmedText,
  };
}
