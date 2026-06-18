import { useEffect, useState, useCallback } from 'react';

export const useTelegram = () => {
    const [webApp, setWebApp] = useState(null);
    const [user, setUser] = useState(null);
    const [isReady, setIsReady] = useState(false);
    const [theme, setTheme] = useState('light');
    const [phoneNumber, setPhoneNumber] = useState('');

    useEffect(() => {
        const initTelegram = () => {
            const tg = window.Telegram?.WebApp;
            if (!tg) {
                console.warn('Telegram WebApp not found');
                return;
            }
            setWebApp(tg);

            // Получаем пользователя
            const userData = tg.initDataUnsafe?.user || null;
            setUser(userData);

            // Пытаемся получить номер телефона из userData (если есть)
            if (userData?.phone_number) {
                setPhoneNumber(userData.phone_number);
            }

            setTheme(tg.colorScheme || 'light');
            tg.ready();
            tg.expand();
            tg.setHeaderColor(tg.colorScheme === 'dark' ? '#1a1a2e' : '#ffffff');
            tg.setBackgroundColor(tg.colorScheme === 'dark' ? '#1a1a2e' : '#ffffff');
            tg.enableClosingConfirmation();
            tg.onEvent('themeChanged', () => {
                setTheme(tg.colorScheme);
                tg.setHeaderColor(tg.colorScheme === 'dark' ? '#1a1a2e' : '#ffffff');
                tg.setBackgroundColor(tg.colorScheme === 'dark' ? '#1a1a2e' : '#ffffff');
            });
            setIsReady(true);
        };

        if (window.Telegram?.WebApp) {
            initTelegram();
        } else {
            const interval = setInterval(() => {
                if (window.Telegram?.WebApp) {
                    initTelegram();
                    clearInterval(interval);
                }
            }, 100);
            setTimeout(() => clearInterval(interval), 5000);
            return () => clearInterval(interval);
        }
    }, []);

    // Функция для запроса номера телефона (если нужна кнопка)
    const requestContact = useCallback(() => {
        if (!webApp) return;
        webApp.requestContact((contact) => {
            if (contact) {
                setPhoneNumber(contact.phone_number);
            }
        });
    }, [webApp]);

    const closeApp = useCallback(() => webApp?.close(), [webApp]);

    const showMainButton = useCallback((text, onClick) => {
        if (!webApp?.MainButton) return;
        webApp.MainButton.setText(text);
        webApp.MainButton.onClick(onClick);
        webApp.MainButton.show();
    }, [webApp]);

    const hideMainButton = useCallback(() => webApp?.MainButton?.hide(), [webApp]);

    const showPopup = useCallback((params) => new Promise((resolve) => {
        webApp?.showPopup(params, resolve);
    }), [webApp]);

    const hapticFeedback = useCallback((type = 'light') => {
        webApp?.HapticFeedback?.impactOccurred(type);
    }, [webApp]);

    const setBackButton = useCallback((visible, onClick) => {
        if (!webApp?.BackButton) return;
        if (visible) {
            webApp.BackButton.onClick(onClick);
            webApp.BackButton.show();
        } else {
            webApp.BackButton.hide();
        }
    }, [webApp]);

    return {
        webApp, user, isReady, theme, phoneNumber,
        requestContact,
        closeApp, showMainButton, hideMainButton,
        showPopup, hapticFeedback, setBackButton,
        updatePhone: async (newPhone) => {
            setPhoneNumber(newPhone);
            if (user?.id) {
                await fetch(`${import.meta.env.VITE_API_URL}/api/users/register`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        telegramId: user.id,
                        firstName: user.first_name,
                        lastName: user.last_name || '',
                        phone: newPhone,
                        email: '' // не трогаем
                    }),
                });
            }
        },
        platform: webApp?.platform || 'unknown',
        viewportHeight: webApp?.viewportHeight || window.innerHeight,
        viewportStableHeight: webApp?.viewportStableHeight || window.innerHeight,
        initData: webApp?.initData || '',
        initDataUnsafe: webApp?.initDataUnsafe || {},
    };
};