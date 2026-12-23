import { useEffect, useRef, useState, type RefObject } from "react";

// Pilha de diálogos abertos: só o do topo responde a Esc e Tab.
const stack: symbol[] = [];

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const getFocusable = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.getClientRects().length > 0
  );

/**
 * Foco de diálogo: entra ao abrir, circula dentro, Esc fecha e volta ao botão
 * de origem. O elemento do ref precisa de tabIndex={-1}.
 */
export function useDialog(
  ref: RefObject<HTMLElement | null>,
  isOpen: boolean,
  onClose: () => void
) {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Capturado durante o render, antes de um autoFocus interno roubar o foco.
  const readOpener = () => ({
    isOpen,
    element: isOpen ? (document.activeElement as HTMLElement | null) : null,
  });
  const [opened, setOpened] = useState(readOpener);
  if (opened.isOpen !== isOpen) setOpened(readOpener());
  const opener = opened.element;

  useEffect(() => {
    if (!isOpen) return;
    const id = Symbol("dialog");
    const node = ref.current;
    stack.push(id);
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    if (node && !node.contains(document.activeElement)) {
      (getFocusable(node)[0] ?? node).focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id || e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      const root = ref.current;
      if (e.key !== "Tab" || !root) return;
      const items = getFocusable(root);
      if (items.length === 0) {
        e.preventDefault();
        root.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const outside = !root.contains(active);
      if (e.shiftKey && (outside || active === first || active === root)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (outside || active === last)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      stack.splice(stack.indexOf(id), 1);
      if (stack.length === 0) {
        document.documentElement.style.overflow = "";
        document.body.style.overflow = "";
      }
      // Adiado: o React pode remontar o efeito e o botão de origem pode sumir junto.
      queueMicrotask(() => {
        if (node?.isConnected && stack.includes(id)) return;
        const active = document.activeElement;
        const focusIsLost = !active || active === document.body || !!node?.contains(active);
        if (!focusIsLost || !opener) return;
        // Origem apagada (ex.: excluir a tarefa): o foco vai para o conteúdo da página.
        (opener.isConnected ? opener : document.getElementById("main-content"))?.focus();
      });
    };
  }, [isOpen, ref, opener]);
}
