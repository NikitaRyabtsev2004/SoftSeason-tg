import { useState, useEffect } from 'react';
import { useCart } from '../context/CartContext';
import { useTelegram } from '../hooks/useTelegram';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Modal from '@mui/material/Modal';
import CircularProgress from '@mui/material/CircularProgress';
import RemoveIcon from '@mui/icons-material/Remove';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import CloseIcon from '@mui/icons-material/Close';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

const Cart = ({ onBack, onClose }) => {
    const { items, removeFromCart, updateQty, total, clearCart } = useCart();
    const { user, phoneNumber, setBackButton } = useTelegram();

    const [name, setName] = useState(user?.first_name + ' ' + (user?.last_name || ''));
    const [phone, setPhone] = useState(phoneNumber || '');
    const [email, setEmail] = useState('');
    const [address, setAddress] = useState('');
    const [deliveryType, setDeliveryType] = useState('Доставка');
    const [deliveryOption, setDeliveryOption] = useState('Стандартная');
    const [middleName, setMiddleName] = useState('');

    const [code, setCode] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [orderId, setOrderId] = useState(null);
    const [paymentUrl, setPaymentUrl] = useState(null);
    const [paymentStatus, setPaymentStatus] = useState(null);
    const [showSuccess, setShowSuccess] = useState(false);

    useEffect(() => {
        setBackButton(true, onBack);
        return () => setBackButton(false, null);
    }, [setBackButton, onBack]);

    const registerUser = async () => {
        if (!user?.id) return;
        try {
            await fetch(`${API_URL}/api/users/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    telegramId: user.id,
                    firstName: user.first_name,
                    lastName: user.last_name || '',
                    phone: phone,
                    email: email,
                }),
            });
        } catch (err) {
            console.error('Ошибка регистрации:', err);
        }
    };

    const handlePlaceOrder = async () => {
        if (!email || !name || !phone || !address) {
            setError('Заполните все обязательные поля');
            return;
        }

        setLoading(true);
        setError('');

        try {
            const response = await fetch(`${API_URL}/api/send-code`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email,
                    name,
                    phone,
                    address,
                    deliveryType,
                    deliveryOption,
                    middleName,
                    items: items.map(item => ({
                        id: item.id,
                        title: item.title,
                        price: item.price,
                        qty: item.qty,
                        size: item.size
                    })),
                    total,
                    telegramId: user?.id
                }),
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Ошибка');

            setOrderId(data.orderId);
            setModalOpen(true);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyCode = async () => {
        if (!code) return;
        setLoading(true);
        setError('');

        try {
            const response = await fetch(`${API_URL}/api/verify-code`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, code, orderId }),
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Неверный код');

            await registerUser();

            if (data.confirmationUrl) {
                setPaymentUrl(data.confirmationUrl);
                window.open(data.confirmationUrl, '_blank');
                setModalOpen(false);
                setPaymentStatus('pending');

                // Запуск проверки оплаты
                if (data.paymentId) {
                    checkPaymentStatus(data.paymentId);
                }
            }
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const checkPaymentStatus = (paymentId) => {
        let attempts = 0;
        const interval = setInterval(async () => {
            attempts++;
            try {
                const res = await fetch(`${API_URL}/api/payment-status/${paymentId}`);
                const data = await res.json();

                if (data.status === 'succeeded') {
                    clearInterval(interval);
                    setPaymentStatus('succeeded');
                    setShowSuccess(true);
                    clearCart();
                    setTimeout(() => onClose?.(), 4500);
                } else if (data.status === 'canceled' || data.status === 'failed') {
                    clearInterval(interval);
                    setError('Платёж не прошёл');
                    setPaymentStatus('failed');
                }
            } catch (e) {
                console.error('Ошибка проверки платежа:', e);
            }

            if (attempts > 70) {
                clearInterval(interval);
                setError('Время ожидания оплаты истекло');
            }
        }, 3000);
    };

    if (items.length === 0 && !showSuccess) {
        return (
            <Box className="cart-empty fade-in">
                <Box className="cart-empty-icon">
                    <ShoppingCartOutlinedIcon sx={{ fontSize: 48, opacity: 0.5 }} />
                </Box>
                <Typography variant="h6" fontWeight={600} gutterBottom>Корзина пуста</Typography>
                <Typography color="text.secondary" fontSize={14}>Добавьте товары из каталога</Typography>
            </Box>
        );
    }

    return (
        <Box className="fade-in">
            <Typography variant="h5" fontWeight={700} gutterBottom>Корзина</Typography>

            {items.map(item => {
                const itemKey = item.key || `${item.id}-${item.size || 'default'}`;
                return (
                    <Box key={itemKey} className="cart-item">
                        <Box
                            component="img"
                            src={item.img?.[0]}
                            alt={item.title}
                            className="cart-item-img"
                        />
                        <Box className="cart-item-info">
                            <Typography className="cart-item-title">
                                {item.title} {item.size && <span style={{ fontSize: '0.85em', color: '#666' }}>— {item.size}</span>}
                            </Typography>
                            <Typography className="cart-item-price">
                                {(item.price * item.qty).toLocaleString('ru-RU')} ₽
                            </Typography>
                            <Box className="cart-item-controls">
                                <IconButton
                                    onClick={() => updateQty(itemKey, item.qty - 1)}
                                    size="small"
                                    sx={{
                                        width: 28, height: 28,
                                        bgcolor: 'var(--tg-btn)',
                                        color: 'var(--tg-btn-text)',
                                        '&:hover': { bgcolor: 'var(--tg-btn)' }
                                    }}
                                >
                                    <RemoveIcon fontSize="small" />
                                </IconButton>
                                <Typography className="cart-item-qty">{item.qty}</Typography>
                                <IconButton
                                    onClick={() => updateQty(itemKey, item.qty + 1)}
                                    size="small"
                                    sx={{
                                        width: 28, height: 28,
                                        bgcolor: 'var(--tg-btn)',
                                        color: 'var(--tg-btn-text)',
                                        '&:hover': { bgcolor: 'var(--tg-btn)' }
                                    }}
                                >
                                    <AddIcon fontSize="small" />
                                </IconButton>
                                <IconButton
                                    onClick={() => removeFromCart(itemKey)}
                                    size="small"
                                    className="cart-item-delete"
                                    color="error"
                                >
                                    <DeleteOutlineOutlinedIcon fontSize="small" />
                                </IconButton>
                            </Box>
                        </Box>
                    </Box>
                );
            })}

            <Box className="cart-total-box">
                <Box className="cart-total-row">
                    <Typography className="cart-total-label">Итого:</Typography>
                    <Typography className="cart-total-value">
                        {total.toLocaleString('ru-RU')} ₽
                    </Typography>
                </Box>
            </Box>

            {showSuccess ? (
                <Box sx={{ textAlign: 'center', py: 4 }}>
                    <CheckCircleIcon sx={{ fontSize: 64, color: '#22c55e', mb: 2 }} />
                    <Typography variant="h6" fontWeight={600}>Заказ успешно оплачен!</Typography>
                    <Typography color="text.secondary">Спасибо за покупку! Чек отправлен на почту.</Typography>
                </Box>
            ) : (
                <>
                    <Box className="cart-form-box">
                        <Typography className="cart-form-title">Данные для заказа</Typography>

                        <Box className="cart-form-field">
                            <TextField
                                fullWidth
                                label="Имя *"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                variant="outlined"
                                size="small"
                                required
                            />
                        </Box>

                        <Box className="cart-form-field">
                            <TextField
                                fullWidth
                                label="Отчество"
                                value={middleName}
                                onChange={(e) => setMiddleName(e.target.value)}
                                variant="outlined"
                                size="small"
                            />
                        </Box>

                        <Box className="cart-form-field">
                            <TextField
                                fullWidth
                                label="Телефон *"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                variant="outlined"
                                size="small"
                                type="tel"
                                placeholder="+7 (999) 000-00-00"
                                required
                            />
                        </Box>

                        <Box className="cart-form-field">
                            <TextField
                                fullWidth
                                label="Email для подтверждения *"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                variant="outlined"
                                size="small"
                                type="email"
                                placeholder="example@mail.ru"
                                required
                            />
                        </Box>

                        <Box className="cart-form-field">
                            <TextField
                                fullWidth
                                label="Адрес доставки *"
                                value={address}
                                onChange={(e) => setAddress(e.target.value)}
                                variant="outlined"
                                size="small"
                                multiline
                                rows={2}
                                placeholder="Город, улица, дом, квартира"
                                required
                            />
                        </Box>

                        <Box className="cart-form-field" sx={{ display: 'flex', gap: 2 }}>
                            <TextField
                                select
                                fullWidth
                                label="Тип доставки"
                                value={deliveryType}
                                onChange={(e) => setDeliveryType(e.target.value)}
                                variant="outlined"
                                size="small"
                            >
                                <MenuItem value="Доставка">Доставка</MenuItem>
                                <MenuItem value="Самовывоз">Самовывоз</MenuItem>
                                <MenuItem value="Почта">Почта</MenuItem>
                            </TextField>

                            <TextField
                                select
                                fullWidth
                                label="Вариант доставки"
                                value={deliveryOption}
                                onChange={(e) => setDeliveryOption(e.target.value)}
                                variant="outlined"
                                size="small"
                            >
                                <MenuItem value="Стандартная">Стандартная</MenuItem>
                                <MenuItem value="Экспресс">Экспресс</MenuItem>
                                <MenuItem value="Эконом">Эконом</MenuItem>
                            </TextField>
                        </Box>
                    </Box>

                    {error && (
                        <Typography color="error" fontSize={14} sx={{ mb: 1 }}>{error}</Typography>
                    )}

                    <Button
                        onClick={handlePlaceOrder}
                        variant="contained"
                        fullWidth
                        size="large"
                        disabled={loading || showSuccess}
                        sx={{ mb: 1.5 }}
                    >
                        {loading ? <CircularProgress size={24} color="inherit" /> : 'Оформить заказ'}
                    </Button>

                    <Button
                        onClick={clearCart}
                        variant="outlined"
                        fullWidth
                        color="error"
                        size="medium"
                    >
                        Очистить корзину
                    </Button>
                </>
            )}

            {/* Модалка для ввода кода */}
            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                aria-labelledby="code-modal"
            >
                <Box sx={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: 320,
                    bgcolor: 'var(--tg-bg)',
                    borderRadius: 3,
                    boxShadow: 24,
                    p: 4,
                    color: 'var(--tg-text)',
                }}>
                    <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                        <Typography variant="h6">Подтверждение</Typography>
                        <IconButton onClick={() => setModalOpen(false)}>
                            <CloseIcon />
                        </IconButton>
                    </Box>
                    <Typography variant="body2" mb={2}>
                        Код отправлен на {email}. Введите его ниже:
                    </Typography>
                    <TextField
                        fullWidth
                        label="Код из письма"
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        variant="outlined"
                        size="small"
                        autoFocus
                        sx={{ mb: 2 }}
                    />
                    {error && (
                        <Typography color="error" fontSize={14} sx={{ mb: 1 }}>{error}</Typography>
                    )}
                    <Button
                        onClick={handleVerifyCode}
                        variant="contained"
                        fullWidth
                        disabled={loading || !code}
                    >
                        {loading ? <CircularProgress size={24} color="inherit" /> : 'Подтвердить'}
                    </Button>
                </Box>
            </Modal>

            {/* Модалка статуса оплаты */}
            <Modal
                open={paymentStatus === 'pending'}
                onClose={() => {}}
                aria-labelledby="payment-modal"
            >
                <Box sx={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: 320,
                    bgcolor: 'var(--tg-bg)',
                    borderRadius: 3,
                    boxShadow: 24,
                    p: 4,
                    color: 'var(--tg-text)',
                    textAlign: 'center',
                }}>
                    <CircularProgress size={48} sx={{ mb: 2 }} />
                    <Typography variant="h6" gutterBottom>Ожидание оплаты</Typography>
                    <Typography variant="body2" color="text.secondary">
                        Оплата обрабатывается. Пожалуйста, подождите...
                    </Typography>
                </Box>
            </Modal>
        </Box>
    );
};

export default Cart;