import { useEffect, useState } from 'react';
import ImageSlider from './ImageSlider';
import { useCart, SIZES } from '../context/CartContext';
import { useTelegram } from '../hooks/useTelegram';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import FormControl from '@mui/material/FormControl';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';

const ProductDetail = ({ product, onBack }) => {
    const { addToCart, items } = useCart();
    const { hapticFeedback, setBackButton } = useTelegram();
    const [selectedSize, setSelectedSize] = useState(SIZES[3]); // M по умолчанию
    const [quantity, setQuantity] = useState(1);
    const [added, setAdded] = useState(false);

    useEffect(() => {
        setBackButton(true, onBack);
        return () => setBackButton(false, null);
    }, [setBackButton, onBack]);

    const handleAdd = () => {
        hapticFeedback('medium');
        addToCart(product, selectedSize, quantity);
        setAdded(true);
        setQuantity(1);
        setTimeout(() => setAdded(false), 1500);
    };

    const mainImages = product.img || [];

    const fields = [
        { label: 'Артикул', value: product.title },
        { label: 'Категория', value: product.category },
        { label: 'Материал', value: product.material },
        { label: 'Цвет', value: product.color },
        { label: 'Длина', value: product.length },
        { label: 'Ширина', value: product.width },
        { label: 'Рукав', value: product.sleeve },
        { label: 'Вес', value: product.weight ? product.weight + ' г' : '-' },
        { label: 'Наличие', value: product.available ? 'В наличии' : 'Нет в наличии' },
    ].filter(f => f.value && f.value !== '-' && f.value !== '0');

    return (
        <Box className="fade-in">
            <ImageSlider images={mainImages} alt={product.title} />

            <Box sx={{ py: 2 }}>
                <Typography className="detail-title">{product.title}</Typography>
                <Typography className="detail-price">
                    {product.price.toLocaleString('ru-RU')} ₽
                </Typography>

                <Box className="detail-section">
                    <Typography className="detail-section-title">Размер</Typography>
                    <FormControl fullWidth size="small">
                        <Select
                            value={selectedSize}
                            onChange={(e) => setSelectedSize(e.target.value)}
                        >
                            {SIZES.map(s => (
                                <MenuItem key={s} value={s}>{s}</MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                </Box>

                <Box className="detail-section">
                    <Typography className="detail-section-title">Количество</Typography>
                    <Box className="qty-control">
                        <IconButton
                            size="small"
                            onClick={() => setQuantity(q => Math.max(1, q - 1))}
                            disabled={quantity <= 1}
                        >
                            <RemoveIcon />
                        </IconButton>
                        <Typography className="qty-value">{quantity}</Typography>
                        <IconButton
                            size="small"
                            onClick={() => setQuantity(q => q + 1)}
                        >
                            <AddIcon />
                        </IconButton>
                    </Box>
                </Box>

                <Box className="detail-section">
                    <Typography className="detail-section-title">Описание</Typography>
                    <Typography className="detail-desc">{product.desc}</Typography>
                </Box>

                <Box className="detail-section">
                    <Typography className="detail-section-title">Характеристики</Typography>
                    {fields.map((field, i) => (
                        <Box key={i} className="detail-row">
                            <Typography className="detail-label">{field.label}</Typography>
                            <Typography className="detail-value">{field.value}</Typography>
                        </Box>
                    ))}
                </Box>

                {product.imgM && (
                    <Box className="detail-section">
                        <Typography className="detail-section-title">Ткань</Typography>
                        <Box className="detail-fabric">
                            <Box className="detail-fabric-circle">
                                <img src={product.imgM} alt="Ткань" />
                            </Box>
                            <Typography className="detail-fabric-label">Состав ткани</Typography>
                        </Box>
                    </Box>
                )}

                <Button
                    onClick={handleAdd}
                    variant="contained"
                    fullWidth
                    size="large"
                    className={`detail-add-btn ${added ? 'added' : ''}`}
                    startIcon={added ? <CheckIcon /> : null}
                >
                    {added
                        ? `Добавлено ${quantity} шт.`
                        : `В корзину · ${(product.price * quantity).toLocaleString('ru-RU')} ₽`
                    }
                </Button>
            </Box>
        </Box>
    );
};

export default ProductDetail;