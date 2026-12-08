import React, {
  createContext,
  useCallback,
  useContext,
  useState,
} from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";

type ToastKind = "info" | "success" | "error";

interface ToastItem {
  id: number;
  msg: string;
  kind: ToastKind;
}

const ToastCtx = createContext<(msg: string, kind?: ToastKind) => void>(() => {});

export const useToast = () => useContext(ToastCtx);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const push = useCallback((msg: string, kind: ToastKind = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => {
      setToasts((t) => t.filter((x) => x.id !== id));
    }, 4500);
  }, []);

  const styles: Record<ToastKind, string> = {
    info: "border-border bg-panel text-slate-200",
    success: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200",
    error: "border-rose-500/40 bg-rose-500/10 text-rose-200",
  };

  const icons: Record<ToastKind, React.ReactNode> = {
    info: <Info className="h-4 w-4 text-quantum" />,
    success: <CheckCircle2 className="h-4 w-4 text-emerald-400" />,
    error: <AlertTriangle className="h-4 w-4 text-rose-400" />,
  };

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-start gap-2 rounded-xl border p-3 text-xs shadow-lg backdrop-blur ${styles[t.kind]}`}
          >
            {icons[t.kind]}
            <span className="break-all leading-relaxed">{t.msg}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
};
