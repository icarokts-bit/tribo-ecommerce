import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import Icon from './Icon';
import { useInstalacao, instalarAgora, abertoComoApp, aparelhoAtual } from '../utils/instalar';

const ABAS = [['computador', 'Computador'], ['android', 'Android'], ['ios', 'iPhone e iPad']];

const PASSOS = {
    computador: [
        ['Chrome', 'Clique no ícone de instalar, no fim da barra de endereço. Se ele não aparecer, abra o menu ⋮, depois "Transmitir, salvar e compartilhar" e "Instalar página como app".'],
        ['Edge', 'Abra o menu ⋯, depois "Mais ferramentas", "Aplicativos" e "Instalar este site como um aplicativo".'],
        ['Mac com Safari', 'No menu Arquivo, clique em "Adicionar ao Dock".'],
    ],
    android: [
        ['1', 'Abra o sistema no Chrome.'],
        ['2', 'Toque no menu ⋮, no canto de cima.'],
        ['3', 'Toque em "Adicionar à tela inicial" e depois em "Instalar".'],
    ],
    ios: [
        ['1', 'Abra o sistema no Safari.'],
        ['2', 'Toque em Compartilhar, o quadrado com a seta para cima. Se não aparecer, toque antes nos três pontinhos.'],
        ['3', 'Toque em "Adicionar à Tela de Início". Se aparecer "Abrir como App da Web", deixe ligado.'],
        ['4', 'Toque em "Adicionar" e entre com seu e-mail e senha no aplicativo.'],
    ],
};

function JanelaInstalar({ onClose }) {
    const { convite, instalado } = useInstalacao();
    const atual = aparelhoAtual();
    const [aba, setAba] = useState(atual);
    const endereco = `${window.location.origin}/login`;

    useEffect(() => {
        const tecla = (e) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', tecla);
        return () => window.removeEventListener('keydown', tecla);
    }, [onClose]);

    return createPortal(
        <div className="fixed inset-0 z-[999] bg-slate-900/70 flex items-center justify-center p-4 print:hidden" onClick={onClose}>
            <div role="dialog" aria-modal="true" aria-label="Instalar o sistema" onClick={e => e.stopPropagation()}
                className="bg-white text-slate-700 rounded-2xl shadow-xl w-full max-w-lg max-h-full overflow-y-auto p-6">
                <div className="flex items-center gap-4 mb-5">
                    <img src="/app-192.png" alt="" className="w-14 h-14 rounded-xl shrink-0" />
                    <div className="flex-1 min-w-0">
                        <h2 className="text-xl font-black text-slate-800">Instalar o sistema</h2>
                        <p className="text-sm text-slate-500">Abre direto pelo ícone, em janela própria.</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Fechar" className="p-2 text-slate-400 hover:text-slate-700 self-start"><Icon name="x" size={20} /></button>
                </div>

                <div className="grid grid-cols-3 gap-1 bg-slate-100 rounded-xl p-1 mb-5">
                    {ABAS.map(([id, nome]) => (
                        <button key={id} type="button" aria-pressed={aba === id} onClick={() => setAba(id)}
                            className={`py-2 px-1 rounded-lg text-sm font-bold ${aba === id ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{nome}</button>
                    ))}
                </div>

                {aba === atual && instalado ? (
                    <p className="bg-emerald-50 border border-emerald-200 text-emerald-700 p-4 rounded-xl text-sm font-bold">Instalado! Procure o ícone "Tribo Sistemas" no seu aparelho.</p>
                ) : aba === atual && convite ? (
                    <button type="button" onClick={instalarAgora} className="w-full p-4 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl flex items-center justify-center gap-2">
                        <Icon name="download-cloud" size={20} />Instalar agora
                    </button>
                ) : (
                    <>
                        {atual === 'computador' && aba !== atual && (
                            <div className="flex items-center gap-4 mb-5">
                                <QRCodeSVG value={endereco} size={112} className="shrink-0" />
                                <p className="text-sm">Aponte a câmera do celular para este código e abra o sistema nele. Depois siga os passos:</p>
                            </div>
                        )}
                        <ol className="space-y-3">
                            {PASSOS[aba].map(([titulo, texto]) => (
                                <li key={titulo} className="flex gap-3 text-sm leading-relaxed">
                                    <span className={`font-black text-indigo-600 shrink-0 ${aba === 'computador' ? 'w-20' : 'w-4'}`}>{titulo}</span>
                                    <span>{texto}</span>
                                </li>
                            ))}
                        </ol>
                        {aba === atual && <p className="text-sm text-slate-500 mt-5">Já instalou? Procure o ícone "Tribo Sistemas" no seu aparelho.</p>}
                    </>
                )}
            </div>
        </div>,
        document.body
    );
}

// Some quando o sistema já está aberto como aplicativo.
export default function InstalarApp({ className = '', classeTexto = '' }) {
    const [aberta, setAberta] = useState(false);
    if (abertoComoApp()) return null;
    return (
        <>
            <button type="button" onClick={() => setAberta(true)} title="Instalar o sistema" aria-label="Instalar o sistema" className={className}>
                <Icon name="download-cloud" size={18} className="shrink-0" />
                <span className={classeTexto}>Instalar o sistema</span>
            </button>
            {aberta && <JanelaInstalar onClose={() => setAberta(false)} />}
        </>
    );
}
