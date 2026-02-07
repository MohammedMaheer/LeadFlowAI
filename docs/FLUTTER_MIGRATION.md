# Flutter Migration Guide

This guide explains how to migrate LeadFlow AI from the current React + Capacitor setup to a native Flutter application.

## Current Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Current Stack                            │
├─────────────────────────────────────────────────────────────┤
│  Frontend: React 18 + TypeScript + Vite + TailwindCSS      │
│  Mobile:   Capacitor 6 (WebView wrapper)                   │
│  Backend:  NestJS 10 + PostgreSQL + Redis                  │
│  AI:       OpenAI API                                       │
└─────────────────────────────────────────────────────────────┘
```

## Target Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Flutter Stack                            │
├─────────────────────────────────────────────────────────────┤
│  Mobile:   Flutter 3.x (Native iOS/Android)                │
│  State:    Riverpod / Bloc                                  │
│  Backend:  NestJS 10 (unchanged)                           │
│  AI:       OpenAI API (unchanged)                          │
└─────────────────────────────────────────────────────────────┘
```

---

## Prerequisites

- Flutter SDK 3.16+ installed
- Dart 3.2+
- Android Studio / Xcode
- Existing backend running

### Install Flutter

```bash
# Windows (using chocolatey)
choco install flutter

# macOS
brew install flutter

# Verify installation
flutter doctor
```

---

## Project Setup

### 1. Create Flutter Project

```bash
# Create new Flutter project alongside existing code
flutter create leadflow_flutter --org com.leadflow --platforms android,ios

cd leadflow_flutter
```

### 2. Project Structure

```
leadflow_flutter/
├── lib/
│   ├── main.dart
│   ├── app.dart
│   ├── core/
│   │   ├── api/
│   │   │   ├── api_client.dart       # HTTP client (maps to src/lib/api.ts)
│   │   │   ├── api_endpoints.dart
│   │   │   └── interceptors/
│   │   ├── auth/
│   │   │   ├── auth_provider.dart
│   │   │   └── auth_state.dart
│   │   ├── config/
│   │   │   └── env_config.dart
│   │   └── utils/
│   │       └── platform_utils.dart
│   ├── features/
│   │   ├── auth/
│   │   │   ├── screens/
│   │   │   ├── widgets/
│   │   │   └── providers/
│   │   ├── dashboard/
│   │   ├── leads/
│   │   ├── campaigns/
│   │   ├── messages/
│   │   └── settings/
│   ├── shared/
│   │   ├── widgets/
│   │   ├── theme/
│   │   └── constants/
│   └── routes/
│       └── app_router.dart
├── android/
├── ios/
├── test/
└── pubspec.yaml
```

### 3. Required Dependencies

Add to `pubspec.yaml`:

```yaml
dependencies:
  flutter:
    sdk: flutter
  
  # State Management
  flutter_riverpod: ^2.4.9
  riverpod_annotation: ^2.3.3
  
  # Networking
  dio: ^5.4.0
  retrofit: ^4.0.3
  
  # Local Storage
  flutter_secure_storage: ^9.0.0
  shared_preferences: ^2.2.2
  
  # Navigation
  go_router: ^13.0.1
  
  # UI Components
  flutter_svg: ^2.0.9
  cached_network_image: ^3.3.1
  shimmer: ^3.0.0
  
  # Forms
  reactive_forms: ^16.1.1
  
  # Utils
  url_launcher: ^6.2.2      # For deep links (WhatsApp, Email, etc.)
  geolocator: ^10.1.0       # Location services
  permission_handler: ^11.1.0
  connectivity_plus: ^5.0.2
  device_info_plus: ^9.1.1
  
  # Code Generation
  json_annotation: ^4.8.1
  freezed_annotation: ^2.4.1

dev_dependencies:
  flutter_test:
    sdk: flutter
  flutter_lints: ^3.0.1
  build_runner: ^2.4.8
  retrofit_generator: ^8.0.6
  json_serializable: ^6.7.1
  freezed: ^2.4.6
  riverpod_generator: ^2.3.9
```

---

## Code Migration Mapping

### API Client (src/lib/api.ts → lib/core/api/)

**React (Current):**
```typescript
// src/lib/api.ts
class ApiClient {
  private accessToken: string | null = null;
  
  async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    // ...
  }
  
  async login(email: string, password: string) {
    return this.request('/auth/signin', { method: 'POST', body: { email, password } });
  }
}
```

**Flutter (Target):**
```dart
// lib/core/api/api_client.dart
import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class ApiClient {
  final Dio _dio;
  final FlutterSecureStorage _storage;
  
  ApiClient({required String baseUrl}) 
    : _dio = Dio(BaseOptions(baseUrl: baseUrl)),
      _storage = const FlutterSecureStorage() {
    _dio.interceptors.add(AuthInterceptor(_storage, _dio));
  }
  
  Future<Response<T>> request<T>(
    String path, {
    String method = 'GET',
    dynamic data,
    Map<String, dynamic>? queryParams,
  }) async {
    return _dio.request<T>(
      path,
      data: data,
      queryParameters: queryParams,
      options: Options(method: method),
    );
  }
}

// lib/core/api/auth_interceptor.dart
class AuthInterceptor extends Interceptor {
  final FlutterSecureStorage _storage;
  final Dio _dio;
  
  AuthInterceptor(this._storage, this._dio);
  
  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) async {
    final token = await _storage.read(key: 'access_token');
    if (token != null) {
      options.headers['Authorization'] = 'Bearer $token';
    }
    handler.next(options);
  }
  
  @override
  void onError(DioException err, ErrorInterceptorHandler handler) async {
    if (err.response?.statusCode == 401) {
      // Handle token refresh
      final refreshed = await _refreshToken();
      if (refreshed) {
        // Retry the request
        handler.resolve(await _dio.fetch(err.requestOptions));
        return;
      }
    }
    handler.next(err);
  }
  
  Future<bool> _refreshToken() async {
    // Implement token refresh logic
    return false;
  }
}
```

### Hooks to Providers (src/hooks/ → lib/features/*/providers/)

**React Hook (Current):**
```typescript
// src/hooks/useLeads.ts
export function useLeads() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['leads'],
    queryFn: () => api.getLeads(),
  });
  
  return { leads: data, isLoading, error, refetch };
}
```

**Flutter Provider (Target):**
```dart
// lib/features/leads/providers/leads_provider.dart
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'leads_provider.g.dart';

@riverpod
class LeadsNotifier extends _$LeadsNotifier {
  @override
  Future<List<Lead>> build() async {
    return _fetchLeads();
  }
  
  Future<List<Lead>> _fetchLeads() async {
    final api = ref.read(apiClientProvider);
    final response = await api.request<List<dynamic>>('/leads');
    return response.data!.map((json) => Lead.fromJson(json)).toList();
  }
  
  Future<void> refresh() async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(_fetchLeads);
  }
  
  Future<void> createLead(Lead lead) async {
    final api = ref.read(apiClientProvider);
    await api.request('/leads', method: 'POST', data: lead.toJson());
    await refresh();
  }
}
```

### Components to Widgets (src/components/ → lib/features/*/widgets/)

**React Component (Current):**
```tsx
// src/components/leads/LeadCard.tsx
export function LeadCard({ lead, onTap }: LeadCardProps) {
  return (
    <div className="p-4 rounded-xl bg-card border" onClick={() => onTap(lead)}>
      <h3 className="font-semibold">{lead.name}</h3>
      <p className="text-muted-foreground">{lead.company}</p>
      <Badge variant={lead.score}>{lead.score}</Badge>
    </div>
  );
}
```

**Flutter Widget (Target):**
```dart
// lib/features/leads/widgets/lead_card.dart
import 'package:flutter/material.dart';

class LeadCard extends StatelessWidget {
  final Lead lead;
  final VoidCallback onTap;
  
  const LeadCard({
    super.key,
    required this.lead,
    required this.onTap,
  });
  
  @override
  Widget build(BuildContext context) {
    return Card(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                lead.name,
                style: Theme.of(context).textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                lead.company ?? '',
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 8),
              ScoreBadge(score: lead.score),
            ],
          ),
        ),
      ),
    );
  }
}
```

### Deep Links (Human-in-the-Loop Messaging)

**React (Current):**
```typescript
// src/lib/deep-links.ts
export function openWhatsApp(phone: string, message: string) {
  const url = `whatsapp://send?phone=${phone}&text=${encodeURIComponent(message)}`;
  window.open(url, '_blank');
}
```

**Flutter (Target):**
```dart
// lib/core/utils/deep_links.dart
import 'package:url_launcher/url_launcher.dart';

class DeepLinks {
  static Future<bool> openWhatsApp(String phone, String message) async {
    final uri = Uri.parse(
      'whatsapp://send?phone=$phone&text=${Uri.encodeComponent(message)}'
    );
    
    if (await canLaunchUrl(uri)) {
      return launchUrl(uri, mode: LaunchMode.externalApplication);
    }
    
    // Fallback to web WhatsApp
    final webUri = Uri.parse(
      'https://wa.me/$phone?text=${Uri.encodeComponent(message)}'
    );
    return launchUrl(webUri, mode: LaunchMode.externalApplication);
  }
  
  static Future<bool> openEmail({
    required String to,
    required String subject,
    required String body,
  }) async {
    final uri = Uri(
      scheme: 'mailto',
      path: to,
      queryParameters: {
        'subject': subject,
        'body': body,
      },
    );
    return launchUrl(uri);
  }
  
  static Future<bool> openLinkedIn(String profileUrl) async {
    final uri = Uri.parse(profileUrl);
    return launchUrl(uri, mode: LaunchMode.externalApplication);
  }
}
```

---

## Theme Migration (TailwindCSS → Flutter Theme)

**Tailwind Colors → Flutter ColorScheme:**

```dart
// lib/shared/theme/app_theme.dart
import 'package:flutter/material.dart';

class AppTheme {
  // Primary colors (from tailwind.config.ts)
  static const primaryColor = Color(0xFF6366F1);  // indigo-500
  static const primaryForeground = Color(0xFFFFFFFF);
  
  // Background colors
  static const background = Color(0xFF0A0A0A);
  static const foreground = Color(0xFFFAFAFA);
  static const card = Color(0xFF171717);
  static const cardForeground = Color(0xFFFAFAFA);
  
  // Status colors
  static const success = Color(0xFF22C55E);
  static const warning = Color(0xFFF59E0B);
  static const destructive = Color(0xFFEF4444);
  
  // Score colors
  static const hotScore = Color(0xFFEF4444);
  static const warmScore = Color(0xFFF59E0B);
  static const coldScore = Color(0xFF3B82F6);
  
  static ThemeData get darkTheme {
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      colorScheme: ColorScheme.dark(
        primary: primaryColor,
        onPrimary: primaryForeground,
        surface: card,
        onSurface: cardForeground,
        background: background,
        onBackground: foreground,
        error: destructive,
      ),
      scaffoldBackgroundColor: background,
      cardTheme: CardTheme(
        color: card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
        ),
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: background,
        foregroundColor: foreground,
        elevation: 0,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: card,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide.none,
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: Colors.white.withOpacity(0.1)),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: primaryColor),
        ),
      ),
    );
  }
}
```

---

## Models (TypeScript Interfaces → Dart Classes)

**TypeScript (Current):**
```typescript
// src/hooks/useLeads.ts
export interface Lead {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  company?: string;
  role?: string;
  score: 'hot' | 'warm' | 'cold';
  scoreValue: number;
  isStarred: boolean;
}
```

**Dart with Freezed (Target):**
```dart
// lib/features/leads/models/lead.dart
import 'package:freezed_annotation/freezed_annotation.dart';

part 'lead.freezed.dart';
part 'lead.g.dart';

enum LeadScore { hot, warm, cold }

@freezed
class Lead with _$Lead {
  const factory Lead({
    required String id,
    required String name,
    String? email,
    String? phone,
    String? company,
    String? role,
    String? industry,
    String? location,
    @Default(LeadScore.warm) LeadScore score,
    @Default(50) int scoreValue,
    @Default(false) bool isStarred,
    DateTime? createdAt,
    DateTime? updatedAt,
  }) = _Lead;
  
  factory Lead.fromJson(Map<String, dynamic> json) => _$LeadFromJson(json);
}
```

---

## Navigation (React Router → GoRouter)

**React (Current):**
```typescript
// src/App.tsx
<BrowserRouter>
  <Routes>
    <Route path="/" element={<Index />} />
    <Route path="/leads" element={<Leads />} />
    <Route path="/campaigns" element={<Campaigns />} />
    <Route path="/auth" element={<Auth />} />
  </Routes>
</BrowserRouter>
```

**Flutter (Target):**
```dart
// lib/routes/app_router.dart
import 'package:go_router/go_router.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final routerProvider = Provider<GoRouter>((ref) {
  final authState = ref.watch(authStateProvider);
  
  return GoRouter(
    initialLocation: '/',
    redirect: (context, state) {
      final isLoggedIn = authState.isAuthenticated;
      final isAuthRoute = state.matchedLocation == '/auth';
      
      if (!isLoggedIn && !isAuthRoute) return '/auth';
      if (isLoggedIn && isAuthRoute) return '/';
      return null;
    },
    routes: [
      GoRoute(
        path: '/auth',
        builder: (context, state) => const AuthScreen(),
      ),
      ShellRoute(
        builder: (context, state, child) => MainShell(child: child),
        routes: [
          GoRoute(
            path: '/',
            builder: (context, state) => const DashboardScreen(),
          ),
          GoRoute(
            path: '/leads',
            builder: (context, state) => const LeadsScreen(),
            routes: [
              GoRoute(
                path: ':id',
                builder: (context, state) => LeadDetailScreen(
                  leadId: state.pathParameters['id']!,
                ),
              ),
            ],
          ),
          GoRoute(
            path: '/campaigns',
            builder: (context, state) => const CampaignsScreen(),
          ),
          GoRoute(
            path: '/settings',
            builder: (context, state) => const SettingsScreen(),
          ),
        ],
      ),
    ],
  );
});
```

---

## Migration Steps

### Phase 1: Setup (1 week)
1. Create Flutter project
2. Setup project structure
3. Configure dependencies
4. Create base theme
5. Setup API client with auth interceptor

### Phase 2: Core Features (2-3 weeks)
1. Authentication flow
2. Dashboard screen
3. Leads list and detail
4. Lead creation/editing

### Phase 3: Advanced Features (2-3 weeks)
1. Campaigns
2. Human-in-loop messaging (deep links)
3. AI suggestions
4. Follow-ups and notifications

### Phase 4: Polish (1 week)
1. Animations and transitions
2. Error handling
3. Offline support
4. Performance optimization

---

## Testing

```dart
// test/features/leads/leads_provider_test.dart
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

class MockApiClient extends Mock implements ApiClient {}

void main() {
  group('LeadsNotifier', () {
    late MockApiClient mockApi;
    
    setUp(() {
      mockApi = MockApiClient();
    });
    
    test('fetches leads on build', () async {
      when(() => mockApi.request<List<dynamic>>('/leads'))
        .thenAnswer((_) async => Response(data: [
          {'id': '1', 'name': 'Test Lead', 'score': 'hot'},
        ]));
      
      final container = ProviderContainer(overrides: [
        apiClientProvider.overrideWithValue(mockApi),
      ]);
      
      final leads = await container.read(leadsNotifierProvider.future);
      
      expect(leads.length, 1);
      expect(leads.first.name, 'Test Lead');
    });
  });
}
```

---

## Keep Backend Unchanged

The NestJS backend remains completely unchanged. Flutter communicates with the same REST API:

- Base URL: `http://localhost:3001/api` (dev) or your production URL
- Same JWT authentication
- Same endpoints
- Same response formats

---

## Resources

- [Flutter Documentation](https://docs.flutter.dev/)
- [Riverpod Documentation](https://riverpod.dev/)
- [GoRouter Documentation](https://pub.dev/packages/go_router)
- [Dio Documentation](https://pub.dev/packages/dio)
- [Freezed Documentation](https://pub.dev/packages/freezed)

---

## Estimated Timeline

| Phase | Duration | Deliverables |
|-------|----------|--------------|
| Setup | 1 week | Project structure, dependencies, theme |
| Core | 2-3 weeks | Auth, Dashboard, Leads CRUD |
| Advanced | 2-3 weeks | Campaigns, Messaging, AI features |
| Polish | 1 week | Animations, error handling, testing |
| **Total** | **6-8 weeks** | Full Flutter app |

---

## Notes

- The backend (NestJS) requires no changes
- All API endpoints remain the same
- Flutter provides better native performance than Capacitor WebView
- Consider keeping the React web app for desktop users
- Deep link functionality works better with native Flutter
