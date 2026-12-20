import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'dart:io';
import 'dart:typed_data';
import '../services/auth_service.dart';
import '../firebase/firebase_service.dart';
import '../utils/constants.dart';
import '../theme/theme_extensions.dart';
import '../widgets/common/app_card.dart';
import '../db/database_helper.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  final _authService = AuthService();
  final _firebaseService = FirebaseService();
  final _nameController = TextEditingController();
  final _formKey = GlobalKey<FormState>();

  File? _selectedImage;
  bool _isLoading = false;
  bool _isEditing = false;
  String? _currentAvatarUrl;

  @override
  void initState() {
    super.initState();
    _loadUserData();
  }

  @override
  void dispose() {
    _nameController.dispose();
    super.dispose();
  }

  Future<void> _loadUserData() async {
    final firebaseUser = _authService.currentUser;
    if (firebaseUser != null) {
      _nameController.text = firebaseUser.displayName ?? '';

      final userData = await _firebaseService.getUser(firebaseUser.uid);
      if (userData != null && mounted) {
        setState(() {
          _currentAvatarUrl = userData.avatar;
        });
      }
    }
  }

  Future<void> _pickImage() async {
    final picker = ImagePicker();

    final choice = await showModalBottomSheet<ImageSource>(
      context: context,
      backgroundColor: context.cardColor,
      builder: (context) => SafeArea(
        child: Wrap(
          children: [
            ListTile(
              leading: const Icon(Icons.photo_camera),
              title: const Text('Chụp ảnh'),
              onTap: () => Navigator.pop(context, ImageSource.camera),
            ),
            ListTile(
              leading: const Icon(Icons.photo_library),
              title: const Text('Chọn từ thư viện'),
              onTap: () => Navigator.pop(context, ImageSource.gallery),
            ),
          ],
        ),
      ),
    );

    if (choice != null) {
      final pickedFile = await picker.pickImage(
        source: choice,
        maxWidth: 512,
        maxHeight: 512,
        imageQuality: 75,
      );

      if (pickedFile != null) {
        setState(() {
          _selectedImage = File(pickedFile.path);
        });
      }
    }
  }

  Future<void> _saveProfile() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() => _isLoading = true);

    try {
      final firebaseUser = _authService.currentUser;
      if (firebaseUser == null) {
        throw Exception('Không tìm thấy người dùng');
      }

      final displayName = _nameController.text.trim();
      String? avatarUrl;
      if (_selectedImage != null) {
        final bytes = await _selectedImage!.readAsBytes();
        avatarUrl = _firebaseService.buildAvatarDataUri(
          Uint8List.fromList(bytes),
          extension: _selectedImage!.path.toLowerCase().endsWith('.png')
              ? '.png'
              : '.jpg',
        );
        if (avatarUrl.length > 900 * 1024) {
          throw Exception('Ảnh quá lớn sau khi nén. Vui lòng chọn ảnh khác.');
        }
      }

      final profileFields = <String, dynamic>{'displayName': displayName};
      if (avatarUrl != null) profileFields['avatar'] = avatarUrl;
      await _firebaseService.updateProfileFields(
          firebaseUser.uid, profileFields);
      await firebaseUser.updateDisplayName(displayName);
      await _authService.reloadUser();

      // Chỉ đồng bộ các trường hồ sơ vào SQLite; các cột học tập hiện có được giữ nguyên.
      await DatabaseHelper.instance.upsertUser(
        id: firebaseUser.uid,
        name: displayName,
        email: firebaseUser.email ?? '',
        avatarUrl: avatarUrl,
      );

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Cập nhật thông tin thành công!'),
            backgroundColor: AppConstants.secondaryColor,
          ),
        );

        setState(() {
          if (avatarUrl != null) _currentAvatarUrl = avatarUrl;
          _selectedImage = null;
          _isEditing = false;
        });

        Navigator.pop(context, true);
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Lỗi: $e'),
            backgroundColor: AppConstants.errorColor,
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  Widget _buildAvatarFallback(String? displayName) {
    final initial = (displayName == null || displayName.trim().isEmpty)
        ? 'U'
        : displayName.trim().characters.first.toUpperCase();
    return Center(
      child: Text(
        initial,
        style: const TextStyle(
          fontSize: 60,
          fontWeight: FontWeight.bold,
          color: Colors.white,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final user = _authService.currentUser;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Thông tin cá nhân'),
        actions: [
          if (!_isEditing)
            IconButton(
              icon: const Icon(Icons.edit),
              onPressed: () => setState(() => _isEditing = true),
              tooltip: 'Chỉnh sửa',
            ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(AppConstants.paddingLarge),
        child: Form(
          key: _formKey,
          child: Column(
            children: [
              // Avatar
              Stack(
                children: [
                  Hero(
                    tag: 'profile_avatar',
                    child: Container(
                      width: 140,
                      height: 140,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: LinearGradient(
                          colors: [
                            context.primaryColor,
                            context.primaryColor.withOpacity(0.7),
                          ],
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: context.primaryColor.withOpacity(0.3),
                            blurRadius: 12,
                            offset: const Offset(0, 6),
                          ),
                        ],
                      ),
                      child: _selectedImage != null
                          ? ClipOval(
                              child: Image.file(
                                _selectedImage!,
                                fit: BoxFit.cover,
                                width: 140,
                                height: 140,
                              ),
                            )
                          : _currentAvatarUrl != null &&
                                  _currentAvatarUrl!.startsWith('/')
                              ? ClipOval(
                                  child: Image.file(
                                    File(_currentAvatarUrl!),
                                    fit: BoxFit.cover,
                                    width: 140,
                                    height: 140,
                                    errorBuilder: (context, error, stackTrace) {
                                      return _buildAvatarFallback(
                                          user?.displayName);
                                    },
                                  ),
                                )
                              : _currentAvatarUrl != null &&
                                      (_currentAvatarUrl!
                                              .startsWith('http://') ||
                                          _currentAvatarUrl!
                                              .startsWith('https://') ||
                                          _currentAvatarUrl!
                                              .startsWith('data:image'))
                                  ? ClipOval(
                                      child: Image.network(
                                        _currentAvatarUrl!,
                                        fit: BoxFit.cover,
                                        width: 140,
                                        height: 140,
                                        errorBuilder:
                                            (context, error, stackTrace) {
                                          return _buildAvatarFallback(
                                              user?.displayName);
                                        },
                                      ),
                                    )
                                  : _buildAvatarFallback(user?.displayName),
                    ),
                  ),
                  if (_isEditing)
                    Positioned(
                      bottom: 0,
                      right: 0,
                      child: GestureDetector(
                        onTap: _pickImage,
                        child: Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: AppConstants.secondaryColor,
                            shape: BoxShape.circle,
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withOpacity(0.2),
                                blurRadius: 6,
                                offset: const Offset(0, 3),
                              ),
                            ],
                          ),
                          child: const Icon(
                            Icons.camera_alt,
                            color: Colors.white,
                            size: 20,
                          ),
                        ),
                      ),
                    ),
                ],
              ),

              const SizedBox(height: AppConstants.paddingLarge),

              // Name field
              AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(
                          Icons.person,
                          color: context.primaryColor,
                          size: 24,
                        ),
                        const SizedBox(width: 12),
                        Text(
                          'Tên hiển thị',
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.bold,
                            color: context.textSecondary,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _nameController,
                      enabled: _isEditing,
                      decoration: InputDecoration(
                        hintText: 'Nhập tên của bạn',
                        border: OutlineInputBorder(
                          borderRadius:
                              BorderRadius.circular(AppConstants.radiusSmall),
                        ),
                        filled: true,
                        fillColor: _isEditing
                            ? context.surfaceColor
                            : context.subtleBackground,
                      ),
                      validator: (value) {
                        if (value == null || value.trim().isEmpty) {
                          return 'Vui lòng nhập tên';
                        }
                        if (value.length < 2) {
                          return 'Tên phải có ít nhất 2 ký tự';
                        }
                        return null;
                      },
                    ),
                  ],
                ),
              ),

              const SizedBox(height: AppConstants.paddingMedium),

              // Email field (readonly)
              AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(
                          Icons.email,
                          color: context.primaryColor,
                          size: 24,
                        ),
                        const SizedBox(width: 12),
                        Text(
                          'Email',
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.bold,
                            color: context.textSecondary,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: context.subtleBackground,
                        borderRadius:
                            BorderRadius.circular(AppConstants.radiusSmall),
                        border: Border.all(
                          color: context.dividerColor,
                        ),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              user?.email ?? '',
                              style: const TextStyle(fontSize: 16),
                            ),
                          ),
                          Icon(
                            Icons.lock,
                            size: 16,
                            color: context.textTertiary,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'Email không thể thay đổi',
                      style: TextStyle(
                        fontSize: 12,
                        color: context.textTertiary,
                      ),
                    ),
                  ],
                ),
              ),

              const SizedBox(height: AppConstants.paddingLarge),

              // Save button
              if (_isEditing)
                Column(
                  children: [
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: _isLoading ? null : _saveProfile,
                        child: _isLoading
                            ? const SizedBox(
                                height: 20,
                                width: 20,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Text(
                                'Lưu thay đổi',
                                style: TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    SizedBox(
                      width: double.infinity,
                      child: TextButton(
                        onPressed: () {
                          setState(() {
                            _isEditing = false;
                            _nameController.text = user?.displayName ?? '';
                            _selectedImage = null;
                          });
                        },
                        child: const Text('Hủy'),
                      ),
                    ),
                  ],
                ),
            ],
          ),
        ),
      ),
    );
  }
}
