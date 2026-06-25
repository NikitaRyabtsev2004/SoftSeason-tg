import { useState, useEffect } from 'react';
import { useCart, SIZES } from '../context/CartContext';
import { useTelegram } from '../hooks/useTelegram';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Modal from '@mui/material/Modal';
import CircularProgress from '@mui/material/CircularProgress';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import AddCircleOutlineOutlinedIcon from '@mui/icons-material/AddCircleOutlineOutlined';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import CloseIcon from '@mui/icons-material/Close';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RemoveIcon from '@mui/icons-material/Remove';
import AddIcon from '@mui/icons-material/Add';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

const Cart = ({ onBack, onClose }) => {
    const { items, removeFromCart, updateItemSize, updateQty, duplicateItem, total, count, clearCart } = useCart();
    const { user, phoneNumber, setBackButton } = useTelegram();

    const [name, setName] = useState(user?.first_name + ' ' + (user?.last_name || ''));
    const [phone, setPhone] = useState(phoneNumber || '');
    const [email, setEmail] = useState('');
    const [address, setAddress] = useState('');
    const [deliveryMethod, setDeliveryMethod] = useState('');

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

    // Загружаем данные пользователя из БД при монтировании
    useEffect(() => {
        const fetchUserData = async () => {
            if (!user?.id) return;
            try {
                const res = await fetch(`${API_URL}/api/users/${user.id}`);
                if (res.ok) {
                    const data = await res.json();
                    if (data.phone) setPhone(data.phone);
                    if (data.email) setEmail(data.email);
                }
            } catch (err) {
                console.error('Ошибка загрузки профиля:', err);
            }
        };
        fetchUserData();
    }, [user]);

    const registerUser = async () => {
        if (!user?.id) return;
        try {
            await fetch(`${API_URL}/api/users/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    telegramId: String(user.id),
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
                    deliveryType: deliveryMethod,
                    deliveryOption: '',
                    items: items.map(item => ({
                        id: item.product.id,
                        title: item.product.title,
                        price: item.price,
                        size: item.size,
                        qty: item.qty || 1,
                    })),
                    total,
                    telegramId: user?.id ? String(user.id) : null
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
        let directChecked = false;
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
                    return;
                } else if (data.status === 'canceled' || data.status === 'failed') {
                    clearInterval(interval);
                    setError('Платёж не прошёл');
                    setPaymentStatus('failed');
                    return;
                }

                // Если после 10 попыток (30 сек) всё ещё pending - проверяем напрямую через ЮKassa
                if (attempts > 10 && !directChecked) {
                    directChecked = true;
                    try {
                        const yooRes = await fetch(`${API_URL}/api/check-payment-by-id/${paymentId}`);
                        if (yooRes.ok) {
                            const yooData = await yooRes.json();
                            if (yooData.status === 'succeeded') {
                                clearInterval(interval);
                                setPaymentStatus('succeeded');
                                setShowSuccess(true);
                                clearCart();
                                setTimeout(() => onClose?.(), 4500);
                                return;
                            } else if (yooData.status === 'canceled') {
                                clearInterval(interval);
                                setError('Платёж не прошёл');
                                setPaymentStatus('failed');
                                return;
                            }
                        }
                    } catch (e) {
                        console.error('Ошибка прямой проверки ЮKassa:', e);
                    }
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

            {items.map(item => (
                <Box key={item.cartItemId} className="cart-item">
                    <Box
                        component="img"
                        src={item.product.img?.[0]}
                        alt={item.product.title}
                        className="cart-item-img"
                    />
                    <Box className="cart-item-info">
                        <Typography className="cart-item-title">
                            {item.product.title}
                        </Typography>
                        <Box className="cart-item-controls">
                            {/* Размер (фиксированные: XXS-XXL) */}
                            <TextField
                                select
                                size="small"
                                value={item.size || 'M'}
                                onChange={(e) => updateItemSize(item.cartItemId, e.target.value)}
                                sx={{ minWidth: 80 }}
                            >
                                {SIZES.map(s => (
                                    <MenuItem key={s} value={s}>{s}</MenuItem>
                                ))}
                            </TextField>

                            {/* Количество */}
                            <Box className="cart-qty-control">
                                <IconButton
                                    size="small"
                                    onClick={() => updateQty(item.cartItemId, (item.qty || 1) - 1)}
                                >
                                    <RemoveIcon fontSize="small" />
                                </IconButton>
                                <Typography className="cart-item-qty">
                                    {item.qty || 1}
                                </Typography>
                                <IconButton
                                    size="small"
                                    onClick={() => updateQty(item.cartItemId, (item.qty || 1) + 1)}
                                >
                                    <AddIcon fontSize="small" />
                                </IconButton>
                            </Box>

                            <Typography className="cart-item-price">
                                {(item.price * (item.qty || 1)).toLocaleString('ru-RU')} ₽
                            </Typography>
                        </Box>
                        <Box className="cart-item-actions">
                            <Button
                                size="small"
                                startIcon={<AddCircleOutlineOutlinedIcon />}
                                onClick={() => duplicateItem(item.cartItemId)}
                                sx={{
                                    textTransform: 'none',
                                    fontSize: '12px',
                                    color: 'var(--tg-btn)',
                                }}
                            >
                                Добавить ещё
                            </Button>
                            <IconButton
                                onClick={() => removeFromCart(item.cartItemId)}
                                size="small"
                                color="error"
                            >
                                <DeleteOutlineOutlinedIcon fontSize="small" />
                            </IconButton>
                        </Box>
                    </Box>
                </Box>
            ))}

            <Box className="cart-total-box">
                <Box className="cart-total-row">
                    <Typography className="cart-total-label">Товаров:</Typography>
                    <Typography className="cart-total-value">{count} шт.</Typography>
                </Box>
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

                        <Box className="cart-form-field">
                            <TextField
                                select
                                fullWidth
                                label="Способ доставки"
                                value={deliveryMethod}
                                onChange={(e) => setDeliveryMethod(e.target.value)}
                                variant="outlined"
                                size="small"
                            >
                                <MenuItem value="">Способ доставки</MenuItem>
                                <MenuItem value="Почта России">Почта России</MenuItem>
                                <MenuItem value="CDEK">CDEK</MenuItem>
                                <MenuItem value="Boxberry">Boxberry</MenuItem>
                                <MenuItem value="Яндекс Доставка">Яндекс Доставка</MenuItem>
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
