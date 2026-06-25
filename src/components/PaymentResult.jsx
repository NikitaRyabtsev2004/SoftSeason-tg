import { useState, useEffect, useRef } from 'react';
import { useTelegram } from '../hooks/useTelegram';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import Divider from '@mui/material/Divider';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const POLL_INTERVAL = 2000; // 2 seconds
const TIMEOUT_MS = 60000;   // 60 seconds

const PaymentResult = ({ onBack }) => {
    const { setBackButton } = useTelegram();
    const [status, setStatus] = useState('loading'); // loading | success | error | timeout
    const [orderDetails, setOrderDetails] = useState(null);
    const [error, setError] = useState('');
    const [elapsed, setElapsed] = useState(0);
    const [manualChecking, setManualChecking] = useState(false);
    const intervalRef = useRef(null);
    const elapsedRef = useRef(null);
    const orderIdRef = useRef(null);

    useEffect(() => {
        setBackButton(true, onBack);
        return () => setBackButton(false, null);
    }, [setBackButton, onBack]);

    const startPolling = () => {
        // Таймер для отслеживания прошедшего времени
        elapsedRef.current = setInterval(() => {
            setElapsed(prev => prev + POLL_INTERVAL);
        }, POLL_INTERVAL);

        let attempts = 0;
        let directCheckDone = false;

        const checkOrder = async () => {
            attempts++;
            const orderId = orderIdRef.current;
            if (!orderId) return;

            try {
                const response = await fetch(`${API_URL}/api/order-status/${orderId}`);
                const data = await response.json();

                if (data.status === 'succeeded') {
                    setStatus('success');
                    setOrderDetails(data.order || {});
                    clearInterval(intervalRef.current);
                    clearInterval(elapsedRef.current);
                    return;
                } else if (data.status === 'canceled' || data.status === 'failed') {
                    setStatus('error');
                    setError('Платёж не был завершён');
                    clearInterval(intervalRef.current);
                    clearInterval(elapsedRef.current);
                    return;
                }

                // Если после 10 попыток (20 сек) всё ещё pending - пробуем напрямую через ЮKassa
                if (attempts > 10 && !directCheckDone) {
                    directCheckDone = true;
                    console.log('🔄 Пробуем прямую проверку через ЮKassa...');
                    try {
                        const yooRes = await fetch(`${API_URL}/api/check-payment-yookassa/${orderId}`);
                        if (yooRes.ok) {
                            const yooData = await yooRes.json();
                            if (yooData.status === 'succeeded') {
                                setStatus('success');
                                if (yooData.order) setOrderDetails(yooData.order);
                                clearInterval(intervalRef.current);
                                clearInterval(elapsedRef.current);
                                return;
                            } else if (yooData.status === 'canceled') {
                                setStatus('error');
                                setError('Платёж не был завершён');
                                clearInterval(intervalRef.current);
                                clearInterval(elapsedRef.current);
                                return;
                            }
                            console.log(`⏳ Статус от ЮKassa: ${yooData.status}`);
                        } else {
                            const errData = await yooRes.json().catch(() => ({}));
                            console.error('❌ Ошибка прямой проверки:', errData);
                        }
                        setManualChecking(false);
                    } catch (e) {
                        console.error('❌ Ошибка прямой проверки ЮKassa:', e);
                        setManualChecking(false);
                    }
                }
            } catch (err) {
                console.error('Ошибка проверки статуса заказа:', err);
            }
        };

        // Запускаем polling каждые 2 секунды
        checkOrder();
        intervalRef.current = setInterval(checkOrder, POLL_INTERVAL);
    };

    useEffect(() => {
        // Получаем orderId из URL
        const params = new URLSearchParams(window.location.search);
        const orderId = params.get('orderId');
        orderIdRef.current = orderId;

        if (!orderId) {
            setStatus('error');
            setError('Не найден идентификатор заказа');
            return;
        }

        startPolling();

        return () => {
            clearInterval(intervalRef.current);
            clearInterval(elapsedRef.current);
        };
    }, []);

    // Проверка таймаута (60 секунд)
    useEffect(() => {
        if (elapsed >= TIMEOUT_MS && status === 'loading') {
            setStatus('timeout');
            clearInterval(intervalRef.current);
            clearInterval(elapsedRef.current);
        }
    }, [elapsed, status]);

    // После успешной оплаты вызываем onBack для очистки состояния
    const handleGoBack = () => {
        if (onBack) onBack();
    };

    const handleManualCheck = async () => {
        setManualChecking(true);
        setStatus('loading');
        setElapsed(0);
        // Restart polling with manual check
        if (intervalRef.current) clearInterval(intervalRef.current);
        if (elapsedRef.current) clearInterval(elapsedRef.current);
        startPolling();
    };

    // Парсим items из JSON строки
    const parsedItems = orderDetails?.items
        ? (typeof orderDetails.items === 'string' ? JSON.parse(orderDetails.items) : orderDetails.items)
        : [];

    if (status === 'loading') {
        return (
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh' }}>
                <CircularProgress size={48} sx={{ mb: 3 }} />
                <Typography variant="h6" sx={{ mb: 1 }}>
                    {manualChecking ? 'Проверяем статус...' : 'Ожидание оплаты...'}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    {Math.floor(elapsed / 1000)} сек.
                </Typography>
                <Button
                    variant="outlined"
                    onClick={handleManualCheck}
                    sx={{ mt: 3 }}
                    size="small"
                >
                    Проверить статус вручную
                </Button>
            </Box>
        );
    }

    if (status === 'timeout') {
        return (
            <Box sx={{ textAlign: 'center', py: 4 }}>
                <ErrorIcon sx={{ fontSize: 80, color: '#f59e0b', mb: 2 }} />
                <Typography variant="h5" fontWeight={700} gutterBottom>
                    Время ожидания истекло
                </Typography>
                <Typography color="text.secondary" sx={{ mb: 3 }}>
                    Платёж обрабатывается дольше обычного.
                </Typography>
                <Button
                    variant="contained"
                    onClick={handleManualCheck}
                    sx={{ mt: 1, mr: 2 }}
                >
                    Проверить ещё раз
                </Button>
                <Button
                    variant="outlined"
                    onClick={handleGoBack}
                    sx={{ mt: 1 }}
                >
                    Вернуться в магазин
                </Button>
            </Box>
        );
    }

    if (status === 'success') {
        return (
            <Box sx={{ textAlign: 'center', py: 4 }}>
                <CheckCircleIcon sx={{ fontSize: 80, color: '#22c55e', mb: 2 }} />
                <Typography variant="h5" fontWeight={700} gutterBottom>
                    ✅ Заказ успешно оплачен!
                </Typography>
                <Typography color="text.secondary" sx={{ mb: 3 }}>
                    Спасибо за покупку! Ваш заказ уже готовится к отправке.
                </Typography>

                {orderDetails && (
                    <Box sx={{ textAlign: 'left', maxWidth: 400, mx: 'auto', mb: 3 }}>
                        <Divider sx={{ mb: 2 }} />
                        <Typography variant="subtitle1" fontWeight={600} gutterBottom>
                            Детали заказа
                        </Typography>

                        {/* Список товаров */}
                        {parsedItems.map((item, idx) => (
                            <Box key={idx} sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                                <Typography variant="body2">
                                    {item.title}{item.size ? ` (${item.size})` : ''} × {item.qty || 1}
                                </Typography>
                                <Typography variant="body2" fontWeight={500}>
                                    {((item.price || 0) * (item.qty || 1)).toLocaleString('ru-RU')} ₽
                                </Typography>
                            </Box>
                        ))}

                        <Divider sx={{ my: 1.5 }} />

                        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography variant="subtitle2">Итого:</Typography>
                            <Typography variant="subtitle2" fontWeight={700}>
                                {Number(orderDetails.total_price).toLocaleString('ru-RU')} ₽
                            </Typography>
                        </Box>

                        {orderDetails.address && (
                            <Box sx={{ mt: 2 }}>
                                <Typography variant="body2" color="text.secondary">
                                    🏠 Адрес доставки: {orderDetails.address}
                                </Typography>
                            </Box>
                        )}
                        {orderDetails.delivery_type && (
                            <Box sx={{ mt: 0.5 }}>
                                <Typography variant="body2" color="text.secondary">
                                    🚚 Доставка: {orderDetails.delivery_type}
                                    {orderDetails.delivery_option ? ` (${orderDetails.delivery_option})` : ''}
                                </Typography>
                            </Box>
                        )}
                    </Box>
                )}

                <Button
                    variant="contained"
                    onClick={handleGoBack}
                    sx={{ mt: 2 }}
                >
                    Вернуться в магазин
                </Button>
            </Box>
        );
    }

    // error status
    return (
        <Box sx={{ textAlign: 'center', py: 4 }}>
            <ErrorIcon sx={{ fontSize: 80, color: '#ef4444', mb: 2 }} />
            <Typography variant="h5" fontWeight={700} gutterBottom>
                ❌ Оплата не прошла
            </Typography>
            <Typography color="text.secondary" sx={{ mb: 3 }}>
                {error || 'Платёж не был завершён. Попробуйте ещё раз.'}
            </Typography>
            <Button
                variant="contained"
                onClick={handleManualCheck}
                sx={{ mt: 1, mr: 2 }}
            >
                Проверить ещё раз
            </Button>
            <Button
                variant="outlined"
                onClick={handleGoBack}
                sx={{ mt: 1 }}
            >
                Вернуться в магазин
            </Button>
        </Box>
    );
};

export default PaymentResult;
