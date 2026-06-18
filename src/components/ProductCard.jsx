import ImageSlider from './ImageSlider';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

const ProductCard = ({ product, onClick }) => {
    return (
        <Box onClick={onClick} className="product-card">
            <Box className="product-card-image">
                <ImageSlider images={product.img} alt={product.title} />
                {product.imgM && (
                    <Box className="product-card-fabric">
                        <img src={product.imgM} alt="ткань" />
                    </Box>
                )}
            </Box>
            <Box className="product-card-info">
                <Typography className="product-card-title">
                    {product.title}
                </Typography>
                <Box className="product-card-footer">
                    <Typography className="product-card-price">
                        {product.price.toLocaleString('ru-RU')} ₽
                    </Typography>
                    <Typography className="product-card-category">
                        {product.category}
                    </Typography>
                </Box>
            </Box>
        </Box>
    );
};

export default ProductCard;