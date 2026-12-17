import React, { useEffect, useState } from "react";
import { Wrench } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { maintenanceService, type MaintenanceState } from "../services/api";

/**
 * Liga/desliga o modo manutenção dos alunos.
 * Ligado: alunos não entram (e quem estava logado é desconectado com um aviso);
 * o professor continua usando tudo normalmente. Desligar reverte na hora.
 */
export const MaintenanceToggle: React.FC = () => {
  const [state, setState] = useState<MaintenanceState | null>(null);
  const [message, setMessage] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    maintenanceService
      .get()
      .then((data) => {
        setState(data);
        setMessage(data.message);
      })
      .catch((error) => console.error("Erro ao ler modo manutenção:", error));
  }, []);

  if (!state) return null;

  const enabled = state.enabled;

  const apply = async () => {
    try {
      setSaving(true);
      const next = await maintenanceService.set(!enabled, message);
      setState(next);
      setMessage(next.message);
      toast.success(
        next.enabled
          ? "Modo manutenção ligado: alunos bloqueados."
          : "Modo manutenção desligado: alunos liberados.",
      );
      setConfirmOpen(false);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error || "Não foi possível alterar o modo manutenção.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 ${
        enabled
          ? "border-amber-300 bg-amber-50"
          : "border-gray-200 bg-surface"
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
        <div className="flex items-start gap-3 flex-1">
          <div
            className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${
              enabled ? "bg-amber-500 text-white" : "bg-gray-100 text-gray-600"
            }`}
          >
            <Wrench size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-black text-gray-900">Modo manutenção</h2>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  enabled
                    ? "bg-amber-500 text-white"
                    : "bg-green-100 text-green-800"
                }`}
              >
                {enabled ? "LIGADO — alunos bloqueados" : "Desligado"}
              </span>
            </div>
            <p className="text-sm text-gray-600 mt-0.5">
              {enabled
                ? "Só o professor consegue entrar. Os alunos veem o aviso abaixo."
                : "Bloqueia o acesso dos alunos (ex.: recesso de fim de ano). O professor continua entrando normalmente."}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          className={`shrink-0 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition-colors ${
            enabled
              ? "bg-green-600 hover:bg-green-700"
              : "bg-amber-500 hover:bg-amber-600"
          }`}
        >
          {enabled ? "Liberar alunos" : "Bloquear alunos"}
        </button>
      </div>

      <label className="block mt-4">
        <span className="block text-xs font-bold text-gray-700 mb-1">
          Mensagem que o aluno vê
        </span>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={500}
          rows={2}
          className="w-full rounded-xl border border-gray-300 bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#D10A11]"
        />
        {enabled && message.trim() !== state.message && (
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              try {
                setSaving(true);
                const next = await maintenanceService.set(true, message);
                setState(next);
                setMessage(next.message);
                toast.success("Mensagem atualizada.");
              } catch {
                toast.error("Não foi possível salvar a mensagem.");
              } finally {
                setSaving(false);
              }
            }}
            className="mt-2 rounded-lg bg-[#003087] px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-900 disabled:opacity-50"
          >
            Salvar mensagem
          </button>
        )}
      </label>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        loading={saving}
        danger={!enabled}
        title={enabled ? "Liberar o acesso dos alunos?" : "Bloquear o acesso dos alunos?"}
        description={
          enabled
            ? "Os alunos voltam a entrar no sistema normalmente."
            : "Os alunos não vão conseguir entrar e quem estiver logado será desconectado com o aviso de manutenção. Você continua usando o painel normalmente. Dá para desfazer a qualquer momento."
        }
        confirmText={enabled ? "Liberar alunos" : "Bloquear alunos"}
        onConfirm={apply}
      />
    </div>
  );
};
