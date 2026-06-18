export const isTelegramWebApp = () => {
    const hasTelegramObject = !!window.Telegram?.WebApp;
    const hasInitData = !!window.Telegram?.WebApp?.initData;
    const userAgent = navigator.userAgent.toLowerCase();
    const isTelegramUA = userAgent.includes('telegram') || userAgent.includes('tgweb');
    return hasTelegramObject && hasInitData && isTelegramUA;
};

export const validateTelegramData = () => {
    const webApp = window.Telegram?.WebApp;
    if (!webApp) return false;
    if (!webApp.initData || webApp.initData.length === 0) return false;
    try {
        const initDataUnsafe = webApp.initDataUnsafe;
        if (!initDataUnsafe?.user?.id) return false;
        return true;
    } catch {
        return false;
    }
};

export const getTelegramUser = () => {
    return window.Telegram?.WebApp?.initDataUnsafe?.user || null;
};

export const getInitData = () => {
    return window.Telegram?.WebApp?.initData || '';
};