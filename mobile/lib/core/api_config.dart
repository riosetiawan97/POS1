class ApiConfig {
  // Use http://localhost:3000 for Chrome (Web) or Windows Desktop
  // If running on Android emulator addressing localhost of the host machine, use http://10.0.2.2:3000
  // For physical devices or iOS simulator, change this to your machine's IP address (e.g. http://192.168.1.100:3000)
  static const String baseUrl =
      'http://localhost:3000'; // Assuming backend is on port 3000

  // Endpoints
  static const String login = '$baseUrl/auth/login';
  static const String register = '$baseUrl/auth/register';
  static const String products = '$baseUrl/products';
  static const String transactions = '$baseUrl/transactions';
}
