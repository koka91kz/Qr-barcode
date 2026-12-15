import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'Произошла непредвиденная ошибка приложения.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught app error:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      let friendly = 'Не удалось загрузить данные. Попробуйте обновить экран.';
      if (this.state.errorMessage.includes('Missing or insufficient permissions')) {
        friendly = 'Нет доступа к облачному складу. Войдите под авторизованным аккаунтом или проверьте код приглашения.';
      } else if (this.state.errorMessage.includes('Quota exceeded')) {
        friendly = 'Превышен дневной лимит бесплатных операций базы данных. Данные сохранены локально на устройстве.';
      }

      return (
        <div className="min-h-dvh bg-slate-950 text-slate-100 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-white">Временная ошибка синхронизации</h2>
            <p className="text-xs text-slate-300 leading-relaxed">{friendly}</p>
            <button
              onClick={this.handleReload}
              className="w-full min-h-[46px] px-4 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Перезагрузить приложение</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
