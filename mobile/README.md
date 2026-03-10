# Mobile POS Application

This is a companion Flutter mobile application for the POS system. It interacts with the existing backend API.

## Prerequisites
- [Flutter SDK](https://docs.flutter.dev/get-started/install) installed on your machine.
- An emulator or physical device connected.
- The backend application must be running (usually on `http://localhost:5000` or similar).

## Getting Started

1. **Install Dependencies**
   Navigate to this directory and run:
   ```bash
   flutter pub get
   ```

2. **Configure API URL**
   If you are running the backend locally and testing on an Android emulator, `localhost` maps to `10.0.2.2`. 
   If you are on a physical device, you will need to update `lib/core/api_config.dart` with your computer's local IP address (e.g., `192.168.1.x`).

3. **Run the App**
   ```bash
   flutter run
   ```

## Structure
- `lib/models/`: Dart data classes representing database entities (User, Product, Transaction).
- `lib/services/`: API interaction logic.
- `lib/screens/`: UI pages mapping to the POS features.
- `lib/core/`: Constants and configuration.
