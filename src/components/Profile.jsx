import { useState, useEffect } from 'react';
import { useTelegram } from '../hooks/useTelegram';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Paper from '@mui/material/Paper';
import Divider from '@mui/material/Divider';
import CircularProgress from '@mui/material/CircularProgress';
import Accordion from '@mui/material/Accordion';
import AccordionSummary from '@mui/material/AccordionSummary';
import AccordionDetails from '@mui/material/AccordionDetails';
import Chip from '@mui/material/Chip';
import PersonIcon from '@mui/icons-material/Person';
import EmailIcon from '@mui/icons-material/Email';
import PhoneIcon from '@mui/icons-material/Phone';
import ShoppingBagIcon from '@mui/icons-material/ShoppingBag';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Button from '@mui/material/Button';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

const Profile = ({ onBack }) => {
    const { user, requestContact, setBackButton } = useTelegram();
    const [profile, setProfile] = useState(null);
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [profileError, setProfileError] = useState('');

    useEffect(() => {
        setBackButton(true, onBack);
        return () => setBackButton(false, null);
    }, [setBackButton, onBack]);

    const fetchProfile = async () => {
        if (!user?.id) {
            setLoading(false);
            return;
        }

        setLoading(true);
        setProfileError('');

        try {
            // Сначала пробуем получить профиль
            const profileRes = await fetch(`${API_URL}/api/users/${String(user.id)}`);

            if (profileRes.ok) {
                const profileData = await profileRes.json();
                setProfile(profileData);
            } else if (profileRes.status === 404) {
                // Пользователь не найден - регистрируем
                console.log('👤 Пользователь не найден, регистрируем...');
                try {
                    const regRes = await fetch(`${API_URL}/api/users/register`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            telegramId: String(user.id),
                            firstName: user.first_name || '',
                            lastName: user.last_name || '',
                            phone: '',
                            email: '',
                        }),
                    });
                    if (regRes.ok) {
                        const regData = await regRes.json();
                        setProfile(regData.user);
                        console.log('✅ Пользователь зарегистрирован');
                    } else {
                        const errData = await regRes.json();
                        console.error('Ошибка регистрации:', errData);
                        setProfileError('Не удалось загрузить профиль');
                    }
                } catch (e) {
                    console.error('Ошибка регистрации:', e);
                    setProfileError('Ошибка соединения с сервером');
                }
            } else {
                console.error('Ошибка загрузки профиля:', profileRes.status);
                setProfileError('Ошибка загрузки профиля');
            }

            // Загружаем заказы
            try {
                const ordersRes = await fetch(`${API_URL}/api/orders/by-telegram/${String(user.id)}`);
                if (ordersRes.ok) {
                    const ordersData = await ordersRes.json();
                    setOrders(ordersData);
                    console.log(`📦 Загружено заказов: ${ordersData.length}`);
                } else {
                    console.error('Ошибка загрузки заказов:', ordersRes.status);
                }
            } catch (e) {
                console.error('Ошибка загрузки заказов:', e);
            }
        } catch (err) {
            console.error('Ошибка загрузки профиля:', err);
            setProfileError('Ошибка соединения с сервером');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchProfile();
    }, [user]);

    const handleRequestPhone = () => {
        requestContact();
        setTimeout(fetchProfile, 2000);
    };

    // Helper: парсим items из JSON
    const parseItems = (items) => {
        if (!items) return [];
        try {
            return typeof items === 'string' ? JSON.parse(items) : items;
        } catch {
            return [];
        }
    };

    // Helper: цвет и текст статуса
    const getStatusInfo = (order) => {
        const paymentStatus = order.payment_status || order.status;

        if (paymentStatus === 'paid' || paymentStatus === 'succeeded') {
            return { label: 'Оплачен', color: 'success' };
        }
        if (paymentStatus === 'pending') {
            return { label: 'В обработке', color: 'warning' };
        }
        if (paymentStatus === 'canceled' || paymentStatus === 'failed') {
            return { label: 'Отменён', color: 'error' };
        }
        return { label: paymentStatus || 'Неизвестно', color: 'default' };
    };

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
                <CircularProgress />
            </Box>
        );
    }

    return (
        <Box className="fade-in">
            <Typography variant="h5" fontWeight={700} gutterBottom>
                Личный кабинет
            </Typography>

            <Paper sx={{ p: 3, mb: 3, bgcolor: 'var(--tg-surface)' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                    <Box sx={{
                        width: 60,
                        height: 60,
                        borderRadius: '50%',
                        bgcolor: 'var(--tg-btn)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--tg-btn-text)',
                        fontSize: 24,
                    }}>
                        {user?.first_name?.[0] || 'U'}
                    </Box>
                    <Box>
                        <Typography variant="h6">
                            {user?.first_name} {user?.last_name || ''}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            Telegram ID: {user?.id}
                        </Typography>
                    </Box>
                </Box>

                {profileError && (
                    <Typography color="error" fontSize={13} sx={{ mb: 1 }}>
                        {profileError}
                    </Typography>
                )}

                <Button variant="outlined" onClick={handleRequestPhone} fullWidth sx={{ mt: 2 }}>
                    Подтвердить номер телефона
                </Button>

                <Divider sx={{ my: 2 }} />

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <PersonIcon fontSize="small" color="action" />
                        <Typography variant="body2">
                            {profile?.first_name || user?.first_name || '—'} {profile?.last_name || user?.last_name || ''}
                        </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <EmailIcon fontSize="small" color="action" />
                        <Typography variant="body2">
                            {profile?.email || 'Не указан'}
                        </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <PhoneIcon fontSize="small" color="action" />
                        <Typography variant="body2">
                            {profile?.phone || 'Не указан'}
                        </Typography>
                    </Box>
                </Box>
            </Paper>

            <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                📦 Мои заказы
            </Typography>

            {orders.length === 0 ? (
                <Paper sx={{ p: 3, textAlign: 'center', bgcolor: 'var(--tg-surface)' }}>
                    <ShoppingBagIcon sx={{ fontSize: 48, opacity: 0.3, mb: 1 }} />
                    <Typography color="text.secondary">У вас ещё нет заказов</Typography>
                </Paper>
            ) : (
                orders.map(order => {
                    const items = parseItems(order.items || order.items_json);
                    const statusInfo = getStatusInfo(order);

                    return (
                        <Accordion
                            key={order.id}
                            sx={{
                                mb: 1.5,
                                bgcolor: 'var(--tg-surface)',
                                borderRadius: '12px !important',
                                '&:before': { display: 'none' },
                                boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                            }}
                        >
                            <AccordionSummary
                                expandIcon={<ExpandMoreIcon />}
                                sx={{ borderRadius: '12px' }}
                            >
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', pr: 1 }}>
                                    <Box>
                                        <Typography variant="subtitle2" fontWeight={600}>
                                            Заказ №{order.id}
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            {new Date(order.created_at || Date.now()).toLocaleDateString('ru-RU')}
                                        </Typography>
                                    </Box>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                        <Typography variant="body2" fontWeight={600}>
                                            {Number(order.total_price).toLocaleString('ru-RU')} ₽
                                        </Typography>
                                        <Chip
                                            label={statusInfo.label}
                                            color={statusInfo.color}
                                            size="small"
                                            variant="outlined"
                                        />
                                    </Box>
                                </Box>
                            </AccordionSummary>
                            <AccordionDetails sx={{ pt: 0 }}>
                                <Divider sx={{ mb: 1.5 }} />

                                {/* Список товаров */}
                                {items.length > 0 ? (
                                    items.map((item, idx) => (
                                        <Box
                                            key={idx}
                                            sx={{
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                py: 0.5,
                                            }}
                                        >
                                            <Typography variant="body2">
                                                {item.title}
                                                {item.size ? ` (${item.size})` : ''}
                                                <Typography variant="caption" color="text.secondary" component="span">
                                                    {' × '}{item.qty || 1}
                                                </Typography>
                                            </Typography>
                                            <Typography variant="body2" fontWeight={500}>
                                                {((item.price || 0) * (item.qty || 1)).toLocaleString('ru-RU')} ₽
                                            </Typography>
                                        </Box>
                                    ))
                                ) : (
                                    <Typography variant="body2" color="text.secondary">
                                        Состав заказа недоступен
                                    </Typography>
                                )}

                                <Divider sx={{ my: 1.5 }} />

                                {/* Детали доставки */}
                                {order.address && (
                                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                                        🏠 {order.address}
                                    </Typography>
                                )}
                                {order.delivery_type && (
                                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                                        🚚 {order.delivery_type}{order.delivery_option ? ` (${order.delivery_option})` : ''}
                                    </Typography>
                                )}

                                {/* Статус платежа */}
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                                    Статус платежа: {order.payment_status || order.status || 'Неизвестно'}
                                </Typography>
                            </AccordionDetails>
                        </Accordion>
                    );
                })
            )}
        </Box>
    );
};

export default Profile;
