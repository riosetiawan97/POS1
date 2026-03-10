import 'package:flutter/material.dart';
import '../models/product_model.dart';
import '../models/transaction_model.dart';
import '../services/api_service.dart';

class PosScreen extends StatefulWidget {
  const PosScreen({super.key});

  @override
  State<PosScreen> createState() => _PosScreenState();
}

class _PosScreenState extends State<PosScreen> {
  final _apiService = ApiService();
  List<Product> _products = [];
  bool _isLoading = true;

  // Cart: Map of productId to TransactionItem
  final Map<int, TransactionItem> _cart = {};

  @override
  void initState() {
    super.initState();
    _fetchProducts();
  }

  Future<void> _fetchProducts() async {
    final products = await _apiService.getProducts();
    setState(() {
      _products = products;
      _isLoading = false;
    });
  }

  void _addToCart(Product product) {
    setState(() {
      if (_cart.containsKey(product.id)) {
        final existingItem = _cart[product.id]!;
        _cart[product.id] = TransactionItem(
          productId: existingItem.productId,
          quantity: existingItem.quantity + 1,
          price: existingItem.price,
        );
      } else {
        _cart[product.id] = TransactionItem(
          productId: product.id,
          quantity: 1,
          price: product.price,
        );
      }
    });
  }

  double get _totalAmount {
    return _cart.values.fold(0, (sum, item) => sum + (item.price * item.quantity));
  }

  Future<void> _checkout() async {
    if (_cart.isEmpty) return;

    final transaction = Transaction(
      totalAmount: _totalAmount,
      paymentMethod: 'CASH', // Hardcoded for simplicity
      items: _cart.values.toList(),
    );

    final success = await _apiService.createTransaction(transaction);
    if (success) {
      setState(() {
        _cart.clear();
      });
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Checkout successful!')),
        );
      }
    } else {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Checkout failed.')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('POS Cashier'),
        actions: [
          IconButton(
            icon: const Icon(Icons.inventory),
            onPressed: () => Navigator.of(context).pushNamed('/products'),
          ),
          IconButton(
            icon: const Icon(Icons.history),
            onPressed: () => Navigator.of(context).pushNamed('/transactions'),
          ),
          IconButton(
            icon: const Icon(Icons.logout),
            onPressed: () async {
              await _apiService.logout();
              if (mounted) {
                Navigator.of(context).pushReplacementNamed('/login');
              }
            },
          ),
        ],
      ),
      body: Row(
        children: [
          // Products Grid
          Expanded(
            flex: 2,
            child: _isLoading
                ? const Center(child: CircularProgressIndicator())
                : GridView.builder(
                    padding: const EdgeInsets.all(8),
                    gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 3,
                      childAspectRatio: 0.8,
                    ),
                    itemCount: _products.length,
                    itemBuilder: (context, index) {
                      final product = _products[index];
                      return Card(
                        child: InkWell(
                          onTap: () => _addToCart(product),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              const Icon(Icons.fastfood, size: 48),
                              const SizedBox(height: 8),
                              Text(product.name, textAlign: TextAlign.center),
                              Text('\$${product.price}', style: const TextStyle(fontWeight: FontWeight.bold)),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
          ),
          // Cart Section
          Expanded(
            flex: 1,
            child: Container(
              color: Colors.grey[200],
              child: Column(
                children: [
                  const Padding(
                    padding: EdgeInsets.all(16.0),
                    child: Text('Current Order', style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
                  ),
                  Expanded(
                    child: ListView.builder(
                      itemCount: _cart.length,
                      itemBuilder: (context, index) {
                        final item = _cart.values.elementAt(index);
                        final product = _products.firstWhere((p) => p.id == item.productId);
                        return ListTile(
                          title: Text(product.name),
                          subtitle: Text('\$${item.price} x ${item.quantity}'),
                          trailing: Text('\$${item.price * item.quantity}'),
                        );
                      },
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.all(16),
                    color: Colors.white,
                    child: Column(
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text('Total:', style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
                            Text('\$$_totalAmount', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
                          ],
                        ),
                        const SizedBox(height: 16),
                        SizedBox(
                          width: double.infinity,
                          child: ElevatedButton(
                            onPressed: _cart.isEmpty ? null : _checkout,
                            style: ElevatedButton.styleFrom(
                              padding: const EdgeInsets.symmetric(vertical: 16),
                            ),
                            child: const Text('Checkout (CASH)', style: TextStyle(fontSize: 18)),
                          ),
                        ),
                      ],
                    ),
                  )
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
