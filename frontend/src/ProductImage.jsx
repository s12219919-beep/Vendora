import { useState } from 'react'
import './ProductImage.css'

const categories = [
  'garden',
  'books',
  'electronics',
  'toys',
  'home',
  'apparel',
  'footwear',
  'sports',
  'jewelry',
  'grocery',
  'beauty',
  'baby',
  'accessories'
]

export default function ProductImage({
  product,
  className = '',
  showLabel = false,
  loading = 'lazy'
}) {
  const [failedSource, setFailedSource] = useState(null)

  const source = product?.image_url?.trim() || ''
  const category = String(product?.category || '')
    .trim()
    .toLowerCase()

  const categoryIndex = categories.indexOf(category)
  const index = categoryIndex >= 0 ? categoryIndex : 13

  const column = index % 4
  const row = Math.floor(index / 4)

  if (source && failedSource !== source) {
    return (
      <img
        className={className}
        src={source}
        alt={product?.title || 'Product'}
        loading={loading}
        referrerPolicy="no-referrer"
        onError={() => setFailedSource(source)}
      />
    )
  }

  return (
    <span
      className={`vendora-category-image ${className}`}
      role="img"
      aria-label={`Illustrative ${product?.category || 'product'} category image`}
      title="Illustrative category image — actual product photo unavailable"
    >
      <span
        className="vendora-category-tile"
        aria-hidden="true"
        style={{
          backgroundPosition:
            `${column * 100 / 3}% ${row * 100 / 3}%`
        }}
      />

      {showLabel && (
        <span className="vendora-category-label">
          Category image
        </span>
      )}
    </span>
  )
}
