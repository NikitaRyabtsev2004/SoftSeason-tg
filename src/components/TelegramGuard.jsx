// src/components/TelegramGuard.jsx
import { useEffect, useState } from 'react';

const TelegramGuard = ({ children }) => {
    const [status, setStatus] = useState('checking'); // 'checking' | 'valid' | 'blocked'

    useEffect(() => {
        let attempts = 0;
        const maxAttempts = 50; // 5 секунд максимум

        const checkTelegram = () => {
            attempts++;

            const tg = window.Telegram?.WebApp;

            // Проверяем наличие объекта
            if (!tg) {
                if (attempts < maxAttempts) {
                    setTimeout(checkTelegram, 100);
                    return;
                }
                setStatus('blocked');
                return;
            }

            // Проверяем initData — это ключевой момент
            const hasInitData = !!tg.initData && tg.initData.length > 0;
            const hasUser = !!tg.initDataUnsafe?.user?.id;

            // Для отладки — выведи в консоль
            console.log('Telegram check:', {
                hasObject: !!tg,
                initData: tg.initData,
                initDataLength: tg.initData?.length,
                user: tg.initDataUnsafe?.user,
                platform: tg.platform,
                attempts
            });

            if (hasInitData && hasUser) {
                setStatus('valid');
            } else if (attempts < maxAttempts) {
                // Иногда initData появляется чуть позже
                setTimeout(checkTelegram, 100);
            } else {
                setStatus('blocked');
            }
        };

        // Даём скрипту время на инициализацию
        setTimeout(checkTelegram, 300);
    }, []);

    if (status === 'checking') {
        return (
            <div style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                height: '100vh',
                backgroundColor: '#1a1a2e',
                color: '#fff',
                fontFamily: 'system-ui, sans-serif'
            }}>
                <div>
                    <div style={{ textAlign: 'center', fontSize: '32px', marginBottom: '16px' }}>⏳</div>
                    <div>Проверка доступа...</div>
                </div>
            </div>
        );
    }

    if (status === 'blocked') {
        return (
            <div style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                alignItems: 'center',
                height: '100vh',
                backgroundColor: '#1a1a2e',
                color: '#fff',
                fontFamily: 'system-ui, sans-serif',
                textAlign: 'center',
                padding: '20px'
            }}>
                <h1 style={{ fontSize: '48px', marginBottom: '20px' }}>🚫</h1>
                <h2>Доступ запрещён</h2>
                <p style={{ maxWidth: '400px', lineHeight: '1.6', opacity: 0.8, marginTop: '12px' }}>
                    Это приложение доступно только внутри Telegram.
                </p>
                <div style={{
                    marginTop: '30px',
                    padding: '15px 25px',
                    background: 'rgba(255,255,255,0.1)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    fontFamily: 'monospace',
                    maxWidth: '90%',
                    wordBreak: 'break-all'
                }}>
                    <div>initData: {window.Telegram?.WebApp?.initData || 'null'}</div>
                    <div style={{ marginTop: '8px' }}>user: {JSON.stringify(window.Telegram?.WebApp?.initDataUnsafe?.user || null)}</div>
                </div>
            </div>
        );
    }

    return children;
};

export default TelegramGuard;