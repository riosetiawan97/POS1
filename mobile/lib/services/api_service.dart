import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../core/api_config.dart';
import '../models/product_model.dart';
import '../models/transaction_model.dart';
import '../models/user_model.dart';

class ApiService {
  Future<Map<String, String>> _getHeaders() async {
    final prefs = await SharedPreferences.getInstance();
    final token = prefs.getString('token'); // In real app, fetch JWT token
    return {
      'Content-Type': 'application/json',
      if (token != null) 'Authorization': 'Bearer $token',
    };
  }

  // Auth Methods
  Future<bool> login(String username, String password) async {
    try {
      final response = await http.post(
        Uri.parse(ApiConfig.login),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'username': username, 'password': password}),
      );

      if (response.statusCode == 200 || response.statusCode == 201) {
        final data = jsonDecode(response.body);
        final prefs = await SharedPreferences.getInstance();
        // Adjust according to actual backend response structure
        await prefs.setString('token', data['access_token'] ?? 'dummy_token');
        return true;
      }
      return false;
    } catch (e) {
      print('Login error: $e');
      return false;
    }
  }

  Future<bool> register(
      String fullName, String email, String username, String password) async {
    try {
      final response = await http.post(
        Uri.parse(ApiConfig.register),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'fullName': fullName,
          'email': email,
          'username': username,
          'password': password,
        }),
      );

      // Successfully created user (usually 201 Created)
      if (response.statusCode == 200 || response.statusCode == 201) {
        // Automatically login after register
        return await login(username, password);
      }
      return false;
    } catch (e) {
      print('Register error: $e');
      return false;
    }
  }

  Future<void> logout() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('token');
  }

  // Products
  Future<List<Product>> getProducts() async {
    try {
      final response = await http.get(
        Uri.parse(ApiConfig.products),
        headers: await _getHeaders(),
      );

      if (response.statusCode == 200) {
        final List<dynamic> data = jsonDecode(response.body);
        return data.map((json) => Product.fromJson(json)).toList();
      }
      return [];
    } catch (e) {
      print('Error fetching products: $e');
      return [];
    }
  }

  // Transactions
  Future<bool> createTransaction(Transaction transaction) async {
    try {
      final response = await http.post(
        Uri.parse(ApiConfig.transactions),
        headers: await _getHeaders(),
        body: jsonEncode(transaction.toJson()),
      );

      return response.statusCode == 200 || response.statusCode == 201;
    } catch (e) {
      print('Error creating transaction: $e');
      return false;
    }
  }

  Future<List<Transaction>> getTransactions() async {
    try {
      final response = await http.get(
        Uri.parse(ApiConfig.transactions),
        headers: await _getHeaders(),
      );

      if (response.statusCode == 200) {
        final List<dynamic> data = jsonDecode(response.body);
        return data.map((json) => Transaction.fromJson(json)).toList();
      }
      return [];
    } catch (e) {
      print('Error fetching transactions: $e');
      return [];
    }
  }
}
