'use client';

import { useState, useEffect } from 'react';
import { ShoppingCart, LayoutGrid, Settings, Minus, Plus } from 'lucide-react';
import Link from 'next/link';
import { getToken } from '@/utils/auth';

export default function POSPage() {
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState<{ product: any, qty: number }[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch(`${API_URL}/products`)
      .then(res => res.json())
      .then(data => setProducts(data))
      .catch(err => console.error(err));
  }, []);

  const addToCart = (product: any) => {
    setCart(prev => {
      const existing = prev.find(item => item.product.id === product.id);
      if (existing) {
        if (existing.qty >= product.stock) return prev; // check stock
        return prev.map(item => item.product.id === product.id ? { ...item, qty: item.qty + 1 } : item);
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  const updateQty = (id: number, delta: number) => {
    setCart(prev => {
      return prev.map(item => {
        if (item.product.id === id) {
          const newQty = item.qty + delta;
          if (newQty <= 0) return item;
          if (newQty === 0) return { ...item, qty: 0 };
          if (newQty > item.product.stock) return item;
          return { ...item, qty: newQty };
        }
        return item;
      }).filter(item => item.qty > 0);
    });
  };

  const total = cart.reduce((sum, item) => sum + (item.product.price * item.qty), 0);

  const handleCheckout = async () => {
    const token = getToken();
    if (cart.length === 0) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/transactions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          paymentMethod: 'CASH',
          items: cart.map(item => ({
            productId: item.product.id,
            quantity: item.qty
          }))
        })
      });
      if (res.ok) {
        alert('Transaction Successful!');
        setCart([]);
        // refresh products to get new stock
        fetch(`${API_URL}/products`)
          .then(res => res.json())
          .then(data => setProducts(data));
      } else {
        const err = await res.json();
        alert('Failed: ' + err.message);
      }
    } catch (e) {
      console.error(e);
      alert('Error connecting to server');
    }
    setLoading(false);
  };

  return (
    <div className="flex h-screen bg-gray-100 overflow-hidden font-sans">
      {/* Sidebar/Menu Removed as per previous request, relying on Layout/Sidebar component from layout.tsx */}

      {/* Main Content - Product Grid */}
      <div className="flex-1 p-8 overflow-y-auto">
        <header className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">Warung POS</h1>
            <p className="text-gray-500">Select products to add to cart</p>
          </div>
          <div className="text-sm text-gray-500">
            {new Date().toLocaleDateString()}
          </div>
        </header>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {products.map((product: any) => (
            <div
              key={product.id}
              onClick={() => product.stock > 0 && addToCart(product)}
              className={`bg-white p-4 rounded-xl shadow-sm border border-transparent hover:border-blue-500 cursor-pointer transition-all group ${product.stock === 0 ? 'opacity-50 grayscale pointer-events-none' : ''}`}
            >
              <div className="aspect-square bg-gray-100 rounded-lg mb-4 flex items-center justify-center text-4xl overflow-hidden relative">
                {product.images && product.images.length > 0 ? (
                  <img
                    src={`${API_URL}${product.images[0].url}`}
                    alt={product.name}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                  />
                ) : (
                  <span>☕</span>
                )}
              </div>
              <h3 className="font-semibold text-gray-800 mb-1">{product.name}</h3>
              <div className="flex justify-between items-center">
                <span className="text-blue-600 font-bold">Rp {product.price.toLocaleString()}</span>
                <span className="text-xs text-gray-500">{product.stock} left</span>
              </div>
            </div>
          ))}
          {products.length === 0 && (
            <div className="col-span-full text-center py-20 text-gray-400">
              <p>No products available.</p>
              <Link href="/products" className="text-blue-600 hover:underline">Go to Inventory to add some.</Link>
            </div>
          )}
        </div>
      </div>

      {/* Cart Sidebar */}
      <div className="w-[400px] bg-white border-l flex flex-col shadow-xl z-20">
        <div className="p-6 border-b">
          <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
            <ShoppingCart className="text-blue-600" />
            Current Order
          </h2>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {cart.length === 0 ? (
            <div className="text-center text-gray-400 mt-20">
              <ShoppingCart size={48} className="mx-auto mb-4 opacity-20" />
              <p>Cart is empty</p>
            </div>
          ) : (
            cart.map(item => (
              <div key={item.product.id} className="flex gap-4 items-center">
                <div className="w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center text-xl overflow-hidden">
                  {item.product.images && item.product.images.length > 0 ? (
                    <img src={`${API_URL}${item.product.images[0].url}`} className="w-full h-full object-cover" />
                  ) : (
                    <span>☕</span>
                  )}
                </div>
                <div className="flex-1">
                  <h4 className="font-medium text-gray-800">{item.product.name}</h4>
                  <p className="text-sm text-gray-500">Rp {item.product.price.toLocaleString()}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => updateQty(item.product.id, -1)} className="p-1 hover:bg-gray-100 rounded text-gray-600">
                    <Minus size={16} />
                  </button>
                  <span className="font-medium w-6 text-center">{item.qty}</span>
                  <button onClick={() => updateQty(item.product.id, 1)} className="p-1 hover:bg-gray-100 rounded text-gray-600">
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-6 bg-gray-50 border-t">
          <div className="flex justify-between mb-2 text-gray-600">
            <span>Subtotal</span>
            <span>Rp {total.toLocaleString()}</span>
          </div>
          <div className="flex justify-between mb-6 text-xl font-bold text-gray-800">
            <span>Total</span>
            <span>Rp {total.toLocaleString()}</span>
          </div>
          <button
            onClick={handleCheckout}
            disabled={cart.length === 0 || loading}
            className="w-full bg-blue-600 text-white py-4 rounded-xl font-semibold hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors shadow-lg shadow-blue-200"
          >
            {loading ? 'Processing...' : 'Charge Rp ' + total.toLocaleString()}
          </button>
        </div>
      </div>
    </div>
  );
}
