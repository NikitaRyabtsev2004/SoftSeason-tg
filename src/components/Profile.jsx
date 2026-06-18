import { useState, useEffect } from 'react';
import { useTelegram } from '../hooks/useTelegram';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Paper from '@mui/material/Paper';
import Divider from '@mui/material/Divider';
import CircularProgress from '@mui/material/CircularProgress';
import PersonIcon from '@mui/icons-material/Person';
import EmailIcon from '@mui/icons-material/Email';
import PhoneIcon from '@mui/icons-material/Phone';
import ShoppingBagIcon from '@mui/icons-material/ShoppingBag';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import Button from '@mui/material/Button';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

const Profile = ({ onBack }) => {
    const { user, requestContact, setBackButton } = useTelegram();
    const [profile, setProfile] = useState(null);
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setBackButton(true, onBack);
        return () => setBackButton(false, null);
    }, [setBackButton, onBack]);

    const fetchProfile = async () => {
        if (!user?.id) return;
        try {
            const [profileRes, ordersRes] = await Promise.all([
                fetch(`${API_URL}/api/users/${user.id}`),
                fetch(`${API_URL}/api/users/${user.id}/orders`)
            ]);
            setProfile(await profileRes.json());
            setOrders(await ordersRes.json());
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchProfile();
    }, [user]);

    const handleRequestPhone = () => {
        requestContact();
        setTimeout(fetchProfile, 1500);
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
                <Button variant="outlined" onClick={handleRequestPhone} fullWidth sx={{ mt: 2 }}>
                    Подтвердить номер телефона
                </Button>

                <Divider sx={{ my: 2 }} />

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <PersonIcon fontSize="small" color="action" />
                        <Typography variant="body2">{profile?.first_name} {profile?.last_name || ''}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <EmailIcon fontSize="small" color="action" />
                        <Typography variant="body2">{profile?.email || 'Не указан'}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <PhoneIcon fontSize="small" color="action" />
                        <Typography variant="body2">{profile?.phone || 'Не указан'}</Typography>
                    </Box>
                </Box>
            </Paper>

            <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                Мои заказы
            </Typography>

            {orders.length === 0 ? (
                <Paper sx={{ p: 3, textAlign: 'center', bgcolor: 'var(--tg-surface)' }}>
                    <ShoppingBagIcon sx={{ fontSize: 48, opacity: 0.3, mb: 1 }} />
                    <Typography color="text.secondary">У вас пока нет заказов</Typography>
                </Paper>
            ) : (
                orders.map(order => (
                    <Paper key={order.id} sx={{ p: 2, mb: 2, bgcolor: 'var(--tg-surface)' }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
                            <Box>
                                <Typography variant="subtitle2" fontWeight={600}>
                                    Заказ #{order.id}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    {new Date(order.created_at || Date.now()).toLocaleDateString('ru-RU')}
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                {order.status === 'paid' ? (
                                    <CheckCircleIcon sx={{ color: '#22c55e', fontSize: 20 }} />
                                ) : (
                                    <CancelIcon sx={{ color: '#ef4444', fontSize: 20 }} />
                                )}
                                <Typography variant="caption" fontWeight={500} color={order.status === 'paid' ? 'success.main' : 'error.main'}>
                                    {order.status === 'paid' ? 'Оплачен' : 'Отменён'}
                                </Typography>
                            </Box>
                        </Box>
                        <Divider sx={{ my: 1 }} />
                        <Typography variant="body2">
                            Сумма: {order.total_price.toLocaleString('ru-RU')} ₽
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                            Товаров: {JSON.parse(order.items).length}
                        </Typography>
                    </Paper>
                ))
            )}
        </Box>
    );
};

export default Profile;