import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let message = 'Gözlənilməz xəta baş verdi.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error) {
        message = 'Verilənlər bazası ilə əlaqə zamanı xəta baş verdi. Zəhmət olmasa səhifəni yeniləyin.';
      }
    } catch {
      if (error.message) {
        message = error.message;
      }
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('NIGHTFALL ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#101A18] text-[#E8EFEA] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#A83E46]/70 bg-[#102D25] p-6 space-y-4 text-center">
            <h1 className="font-display text-xl font-bold text-[#C6A45C]">
              NIGHTFALL — Bağlantı Xətası
            </h1>
            <p className="text-sm text-[#E8EFEA]/80 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-11 rounded-xl bg-[#0B8F62] hover:bg-[#0B8F62]/90 text-sm font-semibold text-[#E8EFEA] transition-colors"
            >
              Səhifəni Yenilə
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
