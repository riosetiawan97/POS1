class TransactionItem {
  final int? id;
  final int productId;
  final int quantity;
  final double price;

  TransactionItem({
    this.id,
    required this.productId,
    required this.quantity,
    required this.price,
  });

  factory TransactionItem.fromJson(Map<String, dynamic> json) {
    return TransactionItem(
      id: json['id'],
      productId: json['productId'],
      quantity: json['quantity'],
      price: (json['price'] as num).toDouble(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'productId': productId,
      'quantity': quantity,
      'price': price,
    };
  }
}

class Transaction {
  final int? id;
  final double totalAmount;
  final String paymentMethod;
  final DateTime? createdAt;
  final List<TransactionItem>? items;

  Transaction({
    this.id,
    required this.totalAmount,
    required this.paymentMethod,
    this.createdAt,
    this.items,
  });

  factory Transaction.fromJson(Map<String, dynamic> json) {
    return Transaction(
      id: json['id'],
      totalAmount: (json['totalAmount'] as num).toDouble(),
      paymentMethod: json['paymentMethod'],
      createdAt: json['createdAt'] != null ? DateTime.parse(json['createdAt']) : null,
      items: json['items'] != null
          ? (json['items'] as List).map((i) => TransactionItem.fromJson(i)).toList()
          : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      if (id != null) 'id': id,
      'totalAmount': totalAmount,
      'paymentMethod': paymentMethod,
      'items': items?.map((i) => i.toJson()).toList(),
    };
  }
}
