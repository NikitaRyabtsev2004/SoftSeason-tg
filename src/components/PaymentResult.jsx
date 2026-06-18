import { useState, useEffect } from 'react';
import { useTelegram } from '../hooks/useTelegram';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

const PaymentResult = ({ onBack }) => {
    const { setBackButton } = useTelegram();
    const [status, setStatus] = useState('loading'); // loading | success | error
    const [orderDetails, setOrderDetails] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        setBackButton(true, onBack);
        return () => setBackButton(false, null);
    }, [setBackButton, onBack]);

    useEffect(() => {
        // Получаем orderId из URL
        const params = new URLSearchParams(window.location.search);
        const orderId = params.get('orderId');

        if (!orderId) {
            setStatus('error');
            setError('Не найден идентификатор заказа');
            return;
        }

        const checkOrder = async () => {
            try {
                const response = await fetch(`${API_URL}/api/order-status/${orderId}`);
                const data = await response.json();

                if (data.status === 'succeeded') {
                    setStatus('success');
                    setOrderDetails(data.order || {});
                } else if (data.status === 'canceled' || data.status === 'failed') {
                    setStatus('error');
                    setError('Платёж не был завершён');
                } else {
                    // Платёж ещё в обработке, проверяем повторно через 5 секунд
                    setTimeout(checkOrder, 5000);
                }
            } catch (err) {
                setStatus('error');
                setError('Ошибка проверки статуса заказа');
            }
        };

        checkOrder();
    }, []);

    if (status === 'loading') {
        return (
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh' }}>
                <CircularProgress size={48} sx={{ mb: 3 }} />
                <Typography variant="h6">Проверка статуса оплаты...</Typography>
            </Box>
        );
    }

    if (status === 'success') {
        return (
            <Box sx={{ textAlign: 'center', py: 4 }}>
                <CheckCircleIcon sx={{ fontSize: 80, color: '#22c55e', mb: 2 }} />
                <Typography variant="h5" fontWeight={700} gutterBottom>
                    Оплата прошла успешно!
                </Typography>
                <Typography color="text.secondary" sx={{ mb: 3 }}>
                    Ваш заказ оформлен. Спасибо за покупку!
                </Typography>
                <Button
                    variant="contained"
                    onClick={onBack}
                    sx={{ mt: 2 }}
                >
                    Вернуться в каталог
                </Button>
            </Box>
        );
    }

    return (
        <Box sx={{ textAlign: 'center', py: 4 }}>
            <ErrorIcon sx={{ fontSize: 80, color: '#ef4444', mb: 2 }} />
            <Typography variant="h5" fontWeight={700} gutterBottom>
                Что-то пошло не так
            </Typography>
            <Typography color="text.secondary" sx={{ mb: 2 }}>
                {error || 'Платёж не был завершён. Попробуйте ещё раз.'}
            </Typography>
            <Button
                variant="contained"
                onClick={onBack}
                sx={{ mt: 2 }}
            >
                Вернуться в каталог
            </Button>
        </Box>
    );
};

export default PaymentResult;