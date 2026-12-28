import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Newspaper,
  Plus,
  Pencil,
  Trash2,
  ArrowRight,
  Save,
  X,
  Bold,
  Italic,
  Underline,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Code,
  RemoveFormatting,
  ChevronRight,
  ChevronLeft,
  ImagePlus,
  Upload,
  Loader2,
  Link2,
  User,
  Clock,
  Send,
  FileText,
} from 'lucide-react';
import API from '../lib/api';
import {
  TEHRAN_OFFSET_ISO,
  extractTehranTimeLatin,
  getTehranTodayIso,
  parseServerTimestamp,
  splitTehranJalaliDateTime,
  toPersianDigits,
  toTehranGregorianIsoDate,
} from '../lib/jalali';
import { useTableSort, type TableSortConfig, type TableSortState } from '../lib/table-sort';
import { resolveEntityImageUrl } from '../lib/image-upload';
import {
  stripHtmlToText,
  validateBlogPostForm,
  type FieldErrors,
} from '../lib/form-validation';
import type { BlogCategory, BlogPost, BlogSortKey, SortOrder, ToastType } from '../types';
import {
  Badge,
  ConfirmModal,
  ActionButton,
  FieldError,
  getFieldClass,
  DataTable,
  RowActions,
  JalaliDatePicker,
  useHasOuterTabGroup,
  type Column,
  type RowActionItem,
} from '@famo/ui';

const BLOG_SORT_CONFIG: TableSortConfig<BlogSortKey> = {
  allowedKeys: ['published_at', 'title', 'views', 'status'],
  defaultSort: 'published_at',
  defaultOrder: 'desc',
  paginationParam: 'per_page',
  columns: [
    { key: 'published_at', label: 'تاریخ انتشار', defaultOrder: 'desc' },
    { key: 'title', label: 'عنوان', defaultOrder: 'asc' },
    { key: 'views', label: 'بازدیدها', defaultOrder: 'desc' },
    { key: 'status', label: 'وضعیت', defaultOrder: 'desc' },
  ],
};

interface BlogPageProps {
  showToast: (message: string, type?: ToastType) => void;
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/pjpeg']);
const ALLOWED_IMAGE_EXT = /\.(jpe?g|jfif|png|webp)$/i;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

type BlogFieldKey =
  | 'title'
  | 'slug'
  | 'category'
  | 'author_name'
  | 'content'
  | 'cover_image'
  | 'published_at';

type PublishMode = 'now' | 'scheduled' | 'draft';

function getTomorrowTehranIso(): string {
  return getTehranTodayIso(new Date(Date.now() + 24 * 60 * 60 * 1000));
}

function getEffectivePublishStatus(post: BlogPost): 'draft' | 'scheduled' | 'published' {
  if (
    post.publish_status === 'draft' ||
    post.publish_status === 'scheduled' ||
    post.publish_status === 'published'
  ) {
    return post.publish_status;
  }
  const isPublished = Boolean(post.published ?? post.is_published);
  if (!isPublished) return 'draft';
  const parsed = parseServerTimestamp(post.published_at);
  if (parsed && parsed.getTime() > Date.now()) {
    return 'scheduled';
  }
  return 'published';
}

function validateImageFile(file: File): string | null {
  const isImage = ALLOWED_IMAGE_TYPES.has(file.type) || ALLOWED_IMAGE_EXT.test(file.name);
  if (!isImage) {
    return 'فقط تصاویر JPG، PNG یا WebP مجاز هستند';
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'حجم تصویر نباید بیشتر از ۱۰ مگابایت باشد';
  }
  return null;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export const BlogPage: React.FC<BlogPageProps> = ({ showToast }) => {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [isEditingView, setIsEditingView] = useState(false);
  const [editingPostId, setEditingPostId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BlogPost | null>(null);

  const [formState, setFormState] = useState({
    title: '',
    slug: '',
    category_id: '',
    category: '',
    author_name: '',
    cover_image: '',
    excerpt: '',
    content: '',
    meta_description: '',
    publish_mode: 'now' as PublishMode,
    published_date: '',
    published_time: '10:00',
  });
  const [editingOriginalStatus, setEditingOriginalStatus] = useState<
    'draft' | 'scheduled' | 'published' | null
  >(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [showCoverUrlInput, setShowCoverUrlInput] = useState(false);
  const [isDraggingCover, setIsDraggingCover] = useState(false);
  const [uploadingBodyImage, setUploadingBodyImage] = useState(false);
  const [bodyImageError, setBodyImageError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors<BlogFieldKey>>({});

  const editorRef = useRef<HTMLDivElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const bodyImageInputRef = useRef<HTMLInputElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const sortCtrlRef = useRef<ReturnType<typeof useTableSort<BlogSortKey>> | null>(null);

  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoriesError(null);
    try {
      const res = await API.getBlogCategories();
      const rows = Array.isArray(res.data) ? res.data : [];
      setCategories(rows);
      return rows;
    } catch {
      setCategoriesError('خطا در دریافت دسته‌بندی‌ها');
      return [];
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  const loadPosts = useCallback(
    async (
      targetPage?: number,
      sortOverride?: { sort?: BlogSortKey; order?: SortOrder }
    ) => {
      const pageToLoad = targetPage ?? sortCtrlRef.current?.page ?? 1;
      const activeSort = sortOverride?.sort ?? sortCtrlRef.current?.sort ?? 'published_at';
      const activeOrder = sortOverride?.order ?? sortCtrlRef.current?.order ?? 'desc';
      const guard = sortCtrlRef.current?.startRequest();
      sortCtrlRef.current?.setPage(pageToLoad);

      setLoading(true);
      try {
        const res = await API.getBlogPosts(
          {
            page: pageToLoad,
            per_page: 20,
            sort: activeSort,
            order: activeOrder,
          },
          guard?.signal
        );
        if (guard && !guard.isLatest()) return;

        const rows = res.data?.posts || [];
        setPosts(rows);
        setPage(res.pagination?.page || pageToLoad);
        setTotalPages(Math.max(1, res.pagination?.total_pages || 1));
        setTotalRecords(res.pagination?.total ?? rows.length);
        sortCtrlRef.current?.syncFromResponse(res.pagination);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError' || (guard && !guard.isLatest())) {
          return;
        }
        showToast('خطا در بارگذاری پست‌های وبلاگ', 'error');
      } finally {
        if (!guard || guard.isLatest()) {
          setLoading(false);
        }
      }
    },
    [showToast]
  );

  const sortCtrl = useTableSort<BlogSortKey>(
    { ...BLOG_SORT_CONFIG, isActive: !isEditingView },
    useCallback(
      (next: TableSortState<BlogSortKey>) => {
        loadPosts(next.page, { sort: next.sort, order: next.order });
      },
      [loadPosts]
    )
  );
  sortCtrlRef.current = sortCtrl;

  useEffect(() => {
    loadCategories();
    loadPosts(sortCtrl.page, { sort: sortCtrl.sort, order: sortCtrl.order });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (coverPreviewUrl && coverPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(coverPreviewUrl);
      }
    };
  }, [coverPreviewUrl]);

  const setSelectedCoverFile = (file: File | null) => {
    if (!file) {
      if (coverPreviewUrl && coverPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(coverPreviewUrl);
      }
      setCoverFile(null);
      setCoverPreviewUrl(null);
      return;
    }

    const validationError = validateImageFile(file);
    if (validationError) {
      setErrors((prev) => ({ ...prev, cover_image: validationError }));
      return;
    }

    if (coverPreviewUrl && coverPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(coverPreviewUrl);
    }
    setCoverFile(file);
    setCoverPreviewUrl(URL.createObjectURL(file));
    setErrors((prev) => ({ ...prev, cover_image: undefined }));
    setShowCoverUrlInput(false);
  };

  const clearCover = () => {
    setSelectedCoverFile(null);
    setFormState((prev) => ({ ...prev, cover_image: '' }));
    if (coverInputRef.current) {
      coverInputRef.current.value = '';
    }
    setErrors((prev) => ({ ...prev, cover_image: undefined }));
  };

  const openEditor = async (post?: BlogPost) => {
    setErrors({});
    setBodyImageError(null);
    setSelectedCoverFile(null);
    setShowCoverUrlInput(false);

    const availableCats = categories.length > 0 ? categories : await loadCategories();

    if (post) {
      try {
        const res = await API.getBlogPost(post.id);
        const fullPost = res.data?.post || post;
        const matchedCat =
          availableCats.find((c) => fullPost.category_id && c.id === Number(fullPost.category_id)) ||
          availableCats.find(
            (c) =>
              (fullPost.category_slug && c.slug === fullPost.category_slug) ||
              (fullPost.category_name && c.name === fullPost.category_name) ||
              (fullPost.category && (c.slug === fullPost.category || c.name === fullPost.category))
          );

        const effectiveStatus = getEffectivePublishStatus(fullPost);
        const publishMode: PublishMode =
          effectiveStatus === 'draft'
            ? 'draft'
            : effectiveStatus === 'scheduled'
              ? 'scheduled'
              : 'now';
        const existingDate =
          effectiveStatus === 'scheduled'
            ? toTehranGregorianIsoDate(fullPost.published_at) || getTomorrowTehranIso()
            : '';
        const existingTime =
          effectiveStatus === 'scheduled'
            ? extractTehranTimeLatin(fullPost.published_at) || '10:00'
            : '10:00';

        setEditingPostId(fullPost.id);
        setEditingOriginalStatus(effectiveStatus);
        setFormState({
          title: String(fullPost.title ?? ''),
          slug: String(fullPost.slug ?? ''),
          category_id: matchedCat ? String(matchedCat.id) : fullPost.category_id ? String(fullPost.category_id) : '',
          category: matchedCat
            ? matchedCat.name
            : String(fullPost.category_name ?? fullPost.category ?? ''),
          author_name: String(fullPost.author_name ?? ''),
          cover_image: String(fullPost.cover_image ?? ''),
          excerpt: String(fullPost.excerpt ?? ''),
          content: String(fullPost.content ?? ''),
          meta_description: String(fullPost.meta_description ?? ''),
          publish_mode: publishMode,
          published_date: existingDate,
          published_time: existingTime,
        });
        setIsEditingView(true);
        setTimeout(() => {
          if (editorRef.current) {
            editorRef.current.innerHTML = String(fullPost.content ?? '');
          }
        }, 30);
      } catch (err) {
        showToast((err as Error).message || 'خطا در دریافت اطلاعات پست', 'error');
      }
    } else {
      setEditingPostId(null);
      setEditingOriginalStatus(null);
      setFormState({
        title: '',
        slug: '',
        category_id: '',
        category: '',
        author_name: '',
        cover_image: '',
        excerpt: '',
        content: '',
        meta_description: '',
        publish_mode: 'now',
        published_date: getTomorrowTehranIso(),
        published_time: '10:00',
      });
      setIsEditingView(true);
      setTimeout(() => {
        if (editorRef.current) {
          editorRef.current.innerHTML = '';
        }
      }, 30);
    }
  };

  const closeEditor = () => {
    setSelectedCoverFile(null);
    setBodyImageError(null);
    setIsEditingView(false);
    setErrors({});
  };

  const syncEditorContent = () => {
    const html = editorRef.current?.innerHTML || '';
    setFormState((prev) => ({
      ...prev,
      content: html,
    }));
    if (errors.content && (stripHtmlToText(html) || /<img\b/i.test(html))) {
      setErrors((prev) => ({ ...prev, content: undefined }));
    }
  };

  const saveEditorSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) return;
    const range = sel.getRangeAt(0);
    if (editorRef.current.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  const insertHtmlAtSelection = (html: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();

    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      if (savedRangeRef.current && editor.contains(savedRangeRef.current.commonAncestorContainer)) {
        sel.addRange(savedRangeRef.current);
      } else {
        const range = document.createRange();
        range.selectNodeContents(editor);
        range.collapse(false);
        sel.addRange(range);
      }
    }

    const inserted = document.execCommand('insertHTML', false, html);
    if (!inserted) {
      editor.innerHTML += html;
    }
    savedRangeRef.current = null;
    syncEditorContent();
  };

  const uploadAndInsertBodyImage = async (file: File) => {
    setBodyImageError(null);
    const validationError = validateImageFile(file);
    if (validationError) {
      setBodyImageError(validationError);
      showToast(validationError, 'error');
      return;
    }

    setUploadingBodyImage(true);
    try {
      const res = await API.uploadBlogImage(file);
      const uploadedUrl = res.data?.url || (res.data?.path ? resolveEntityImageUrl(res.data.path) : null);
      if (!uploadedUrl) {
        throw new Error('آدرس تصویر آپلودشده دریافت نشد');
      }
      const altText = escapeHtmlAttr(
        formState.title.trim() || file.name.replace(/\.[^.]+$/, '') || 'تصویر مقاله'
      );
      const safeUrl = escapeHtmlAttr(uploadedUrl);
      insertHtmlAtSelection(
        `<figure class="blog-figure"><img src="${safeUrl}" alt="${altText}" loading="lazy" decoding="async" /></figure><p><br></p>`
      );
      showToast('تصویر در متن مقاله درج شد', 'success');
    } catch (err) {
      const msg = (err as Error).message || 'خطا در آپلود تصویر مقاله';
      setBodyImageError(msg);
      showToast(msg, 'error');
    } finally {
      setUploadingBodyImage(false);
      if (bodyImageInputRef.current) {
        bodyImageInputRef.current.value = '';
      }
    }
  };

  const handleEditorPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageItem = items.find((item) => item.kind === 'file' && item.type.startsWith('image/'));
    if (imageItem) {
      const file = imageItem.getAsFile();
      if (file) {
        e.preventDefault();
        saveEditorSelection();
        void uploadAndInsertBodyImage(file);
      }
    }
  };

  const handleEditorDrop = (e: React.DragEvent<HTMLDivElement>) => {
    const files = Array.from(e.dataTransfer?.files || []);
    const imageFile = files.find((f) => f.type.startsWith('image/') || ALLOWED_IMAGE_EXT.test(f.name));
    if (imageFile) {
      e.preventDefault();
      e.stopPropagation();
      saveEditorSelection();
      void uploadAndInsertBodyImage(imageFile);
    }
  };

  const applyCommand = (command: string, value?: string) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    if (value) {
      document.execCommand('formatBlock', false, `<${value}>`);
    } else {
      document.execCommand(command, false, undefined);
    }
    syncEditorContent();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || uploadingBodyImage) return;

    const currentHtml =
      editorRef.current?.innerHTML.trim() || String(formState.content ?? '').trim();
    const validationErrors = validateBlogPostForm({
      title: formState.title,
      slug: formState.slug,
      category: formState.category_id || formState.category,
      author_name: formState.author_name,
      content: currentHtml,
      cover_image: formState.cover_image,
      hasCoverImageFile: Boolean(coverFile),
      publish_mode: formState.publish_mode,
      published_date: formState.published_date,
      published_time: formState.published_time,
    });
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      showToast('لطفاً فیلدهای الزامی مقاله را تکمیل کنید', 'error');
      return;
    }

    const isPublished = formState.publish_mode !== 'draft';
    let publishedAtPayload: string | null | undefined;
    if (formState.publish_mode === 'draft') {
      publishedAtPayload = null;
    } else if (formState.publish_mode === 'scheduled') {
      publishedAtPayload = `${formState.published_date}T${formState.published_time}:00${TEHRAN_OFFSET_ISO}`;
    } else if (editingOriginalStatus === 'scheduled') {
      publishedAtPayload = new Date().toISOString();
    } else {
      publishedAtPayload = undefined;
    }

    setSubmitting(true);
    try {
      const numericCatId = formState.category_id ? Number(formState.category_id) : null;
      await API.saveBlogPost(
        {
          title: String(formState.title ?? '').trim(),
          slug: String(formState.slug ?? '').trim(),
          category_id: numericCatId && numericCatId > 0 ? numericCatId : null,
          category: String(formState.category ?? '').trim() || undefined,
          author_name: String(formState.author_name ?? '').trim() || null,
          cover_image: coverFile ? undefined : String(formState.cover_image ?? '').trim() || null,
          cover_image_file: coverFile,
          excerpt: String(formState.excerpt ?? '').trim(),
          content: currentHtml,
          meta_description: String(formState.meta_description ?? '').trim(),
          published: isPublished,
          published_at: publishedAtPayload,
        },
        editingPostId
      );
      setSelectedCoverFile(null);
      setIsEditingView(false);
      setErrors({});
      await loadPosts();
      const successMsg =
        formState.publish_mode === 'draft'
          ? 'پیش‌نویس ذخیره شد'
          : formState.publish_mode === 'scheduled'
            ? 'پست برای انتشار زمان‌بندی شد'
            : editingPostId && editingOriginalStatus === 'published'
              ? 'پست به‌روزرسانی شد'
              : 'پست جدید منتشر شد';
      showToast(successMsg, 'success');
    } catch (err) {
      showToast((err as Error).message || 'خطا در ذخیره پست', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await API.deleteBlogPost(deleteTarget.id);
      setDeleteTarget(null);
      await loadPosts();
      showToast('پست وبلاگ حذف شد', 'success');
    } catch (err) {
      showToast((err as Error).message || 'خطا در حذف پست وبلاگ', 'error');
    }
  };

  const hasOuterGroupHeader = useHasOuterTabGroup();
  const activeCoverPreview = coverPreviewUrl || resolveEntityImageUrl(formState.cover_image);

  if (isEditingView) {
    return (
      <div id="page-blog-editor" className="space-y-5">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          {hasOuterGroupHeader ? (
            <h2 className="text-lg sm:text-xl font-bold text-primary flex items-center gap-2">
              <Newspaper className="w-5 h-5" aria-hidden="true" />
              <span>{editingPostId ? 'ویرایش پست وبلاگ' : 'افزودن پست جدید'}</span>
            </h2>
          ) : (
            <h1 className="text-2xl font-bold text-primary flex items-center gap-2">
              <Newspaper className="w-6 h-6" aria-hidden="true" />
              <span>{editingPostId ? 'ویرایش پست وبلاگ' : 'افزودن پست جدید'}</span>
            </h1>
          )}
          <ActionButton
            type="button"
            variant="secondary"
            disabled={submitting || uploadingBodyImage}
            onClick={closeEditor}
            icon={<ArrowRight className="w-4 h-4" />}
            aria-label="بازگشت به فهرست"
            className="px-4 py-2.5 whitespace-nowrap"
          >
            <span>بازگشت</span>
          </ActionButton>
        </div>

        <form
          id="blogPostForm"
          noValidate
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="blogTitleInput" className="block text-xs font-medium text-slate-600 mb-1">
                عنوان پست <span className="text-red-500">*</span>
              </label>
              <input
                id="blogTitleInput"
                type="text"
                placeholder="عنوان مقاله آموزشی..."
                aria-invalid={Boolean(errors.title)}
                value={formState.title}
                onChange={(e) => {
                  setFormState({ ...formState, title: e.target.value });
                  if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
                }}
                className={getFieldClass(Boolean(errors.title))}
              />
              <FieldError message={errors.title} />
            </div>
            <div>
              <label htmlFor="blogSlugInput" className="block text-xs font-medium text-slate-600 mb-1">
                اسلاگ (URL) <span className="text-red-500">*</span>
              </label>
              <input
                id="blogSlugInput"
                type="text"
                placeholder="my-blog-post"
                dir="ltr"
                aria-invalid={Boolean(errors.slug)}
                value={formState.slug}
                onChange={(e) => {
                  setFormState({ ...formState, slug: e.target.value });
                  if (errors.slug) setErrors((prev) => ({ ...prev, slug: undefined }));
                }}
                className={getFieldClass(Boolean(errors.slug), 'text-start')}
              />
              <FieldError message={errors.slug} />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="blogCategorySelect" className="block text-xs font-medium text-slate-600">
                  دسته‌بندی <span className="text-red-500">*</span>
                </label>
                {categoriesError && (
                  <button
                    type="button"
                    onClick={() => void loadCategories()}
                    className="text-xs text-primary hover:underline cursor-pointer"
                  >
                    تلاش مجدد
                  </button>
                )}
              </div>
              <select
                id="blogCategorySelect"
                aria-invalid={Boolean(errors.category)}
                disabled={categoriesLoading}
                value={formState.category_id}
                onChange={(e) => {
                  const selectedId = e.target.value;
                  const cat = categories.find((c) => String(c.id) === selectedId);
                  setFormState({
                    ...formState,
                    category_id: selectedId,
                    category: cat?.name || '',
                  });
                  if (errors.category) setErrors((prev) => ({ ...prev, category: undefined }));
                }}
                className={getFieldClass(Boolean(errors.category))}
              >
                <option value="">
                  {categoriesLoading ? 'در حال بارگذاری دسته‌بندی‌ها...' : 'انتخاب کنید'}
                </option>
                {categories.map((cat) => (
                  <option key={cat.id} value={String(cat.id)}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {categoriesError && (
                <p role="alert" className="mt-1 text-xs text-red-600">
                  {categoriesError}
                </p>
              )}
              <FieldError message={errors.category} />
            </div>
            <div>
              <label htmlFor="blogAuthorInput" className="block text-xs font-medium text-slate-600 mb-1">
                نویسنده مقاله
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="blogAuthorInput"
                  type="text"
                  maxLength={150}
                  placeholder="مثلاً: دکتر محمد موسوی"
                  aria-invalid={Boolean(errors.author_name)}
                  value={formState.author_name}
                  onChange={(e) => {
                    setFormState({ ...formState, author_name: e.target.value });
                    if (errors.author_name) {
                      setErrors((prev) => ({ ...prev, author_name: undefined }));
                    }
                  }}
                  className={getFieldClass(Boolean(errors.author_name), 'pr-9')}
                />
              </div>
              <FieldError message={errors.author_name} />
            </div>
          </div>

          {/* Direct Cover Image Uploader */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-slate-600">
                تصویر کاور مقاله (اختیاری)
              </label>
              <button
                type="button"
                onClick={() => setShowCoverUrlInput((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showCoverUrlInput ? 'مخفی کردن لینک' : 'یا وارد کردن لینک تصویر'}</span>
              </button>
            </div>

            <input
              ref={coverInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                if (file) {
                  setSelectedCoverFile(file);
                }
              }}
            />

            {activeCoverPreview ? (
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                <div className="w-full sm:w-48 aspect-[16/10] rounded-lg overflow-hidden border border-slate-200 bg-white shrink-0">
                  <img
                    src={activeCoverPreview}
                    alt="پیش‌نمایش تصویر کاور"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-2">
                  <p className="text-xs font-medium text-slate-700 truncate">
                    {coverFile ? coverFile.name : 'تصویر کاور فعلی'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {coverFile
                      ? `${(coverFile.size / 1024).toFixed(0)} کیلوبایت — هنگام ذخیره آپلود و به WebP تبدیل می‌شود`
                      : 'نسبت تصویر پیشنهادی: ۱۶ به ۱۰ (افقی)'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>تغییر تصویر</span>
                    </button>
                    <button
                      type="button"
                      onClick={clearCover}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>حذف تصویر</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => coverInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    coverInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingCover(true);
                }}
                onDragLeave={() => setIsDraggingCover(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingCover(false);
                  const file = e.dataTransfer.files?.[0] || null;
                  if (file) {
                    setSelectedCoverFile(file);
                  }
                }}
                className={`flex flex-col items-center justify-center gap-2 px-4 py-7 rounded-xl border-2 border-dashed text-center transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  errors.cover_image
                    ? 'border-red-400 bg-red-50/40'
                    : isDraggingCover
                      ? 'border-primary bg-primary/5'
                      : 'border-slate-300 bg-slate-50/60 hover:border-primary/60 hover:bg-slate-50'
                }`}
              >
                <div className="w-11 h-11 rounded-full bg-white border border-slate-200 flex items-center justify-center text-primary shadow-xs">
                  <ImagePlus className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-slate-700">
                    برای آپلود تصویر کاور کلیک کنید یا فایل را اینجا رها کنید
                  </p>
                  <p className="text-xs text-slate-500">
                    فرمت‌های مجاز: JPG، PNG، WebP • حداکثر حجم: ۱۰ مگابایت • نسبت پیشنهادی: ۱۶:۱۰
                  </p>
                </div>
              </div>
            )}

            {showCoverUrlInput && (
              <div>
                <input
                  type="url"
                  dir="ltr"
                  placeholder="https://example.com/cover.jpg"
                  aria-label="لینک تصویر کاور"
                  aria-invalid={Boolean(errors.cover_image)}
                  value={formState.cover_image}
                  onChange={(e) => {
                    if (coverFile) setSelectedCoverFile(null);
                    setFormState({ ...formState, cover_image: e.target.value });
                    if (errors.cover_image) {
                      setErrors((prev) => ({ ...prev, cover_image: undefined }));
                    }
                  }}
                  className={getFieldClass(Boolean(errors.cover_image), 'text-start')}
                />
              </div>
            )}

            <FieldError message={errors.cover_image} />
          </div>

          <div>
            <label htmlFor="blogExcerptInput" className="block text-xs font-medium text-slate-600 mb-1">
              خلاصه پست
            </label>
            <textarea
              id="blogExcerptInput"
              rows={2}
              placeholder="خلاصه کوتاه برای پیش‌نمایش کارت..."
              value={formState.excerpt}
              onChange={(e) => setFormState({ ...formState, excerpt: e.target.value })}
              className="w-full px-3.5 py-2.5 border-2 border-slate-200 rounded-xl text-sm resize-none focus:outline-none focus:border-primary"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-medium text-slate-600">
                محتوای کامل <span className="text-red-500">*</span>
              </label>
              <span className="text-[11px] text-slate-500">
                می‌توانید تصویر را از نوار ابزار آپلود کنید یا مستقیم داخل متن بکشید/Paste کنید
              </span>
            </div>

            <input
              ref={bodyImageInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void uploadAndInsertBodyImage(file);
                }
              }}
            />

            <div
              className={`border-2 rounded-xl overflow-hidden transition-colors ${
                errors.content
                  ? 'border-red-500 bg-red-50/30 ring-2 ring-red-500/10 input-error-shake'
                  : 'border-slate-200 focus-within:border-primary'
              }`}
            >
              <div
                className="flex flex-wrap items-center gap-1 p-2 bg-slate-50 border-b border-slate-200"
                role="toolbar"
                aria-label="ابزارهای ویرایش متن"
              >
                <button
                  type="button"
                  onClick={() => applyCommand('bold')}
                  title="ضخیم"
                  aria-label="ضخیم"
                  className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                >
                  <Bold className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => applyCommand('italic')}
                  title="مورب"
                  aria-label="مورب"
                  className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                >
                  <Italic className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => applyCommand('underline')}
                  title="زیرخط"
                  aria-label="زیرخط"
                  className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                >
                  <Underline className="w-4 h-4" />
                </button>
                <span className="w-px h-5 bg-slate-200 mx-1" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => applyCommand('formatBlock', 'h2')}
                  title="تیتر ۲"
                  aria-label="تیتر ۲"
                  className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                >
                  <Heading2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => applyCommand('formatBlock', 'h3')}
                  title="تیتر ۳"
                  aria-label="تیتر ۳"
                  className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                >
                  <Heading3 className="w-4 h-4" />
                </button>
                <span className="w-px h-5 bg-slate-200 mx-1" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => applyCommand('insertUnorderedList')}
                  title="لیست نقطه‌ای"
                  aria-label="لیست نقطه‌ای"
                  className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => applyCommand('insertOrderedList')}
                  title="لیست شماره‌دار"
                  aria-label="لیست شماره‌دار"
                  className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                >
                  <ListOrdered className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => applyCommand('formatBlock', 'blockquote')}
                  title="نقل‌قول"
                  aria-label="نقل‌قول"
                  className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                >
                  <Quote className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => applyCommand('formatBlock', 'pre')}
                  title="کد"
                  aria-label="کد"
                  className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                >
                  <Code className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => applyCommand('removeFormat')}
                  title="پاک‌کردن قالب"
                  aria-label="پاک‌کردن قالب"
                  className="p-1.5 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
                >
                  <RemoveFormatting className="w-4 h-4" />
                </button>
                <span className="w-px h-5 bg-slate-200 mx-1" aria-hidden="true" />
                <button
                  type="button"
                  disabled={uploadingBodyImage}
                  onMouseDown={saveEditorSelection}
                  onClick={() => {
                    saveEditorSelection();
                    bodyImageInputRef.current?.click();
                  }}
                  title="آپلود و درج تصویر در متن"
                  aria-label="آپلود و درج تصویر در متن"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-primary/5 hover:border-primary/40 text-xs font-semibold text-primary disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer transition"
                >
                  {uploadingBodyImage ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{uploadingBodyImage ? 'در حال آپلود...' : 'درج تصویر'}</span>
                </button>
              </div>
              <div
                ref={editorRef}
                id="blogEditorContent"
                contentEditable
                dir="rtl"
                role="textbox"
                aria-multiline="true"
                aria-invalid={Boolean(errors.content)}
                data-placeholder="متن کامل پست را اینجا بنویسید..."
                onInput={syncEditorContent}
                onBlur={saveEditorSelection}
                onPaste={handleEditorPaste}
                onDrop={handleEditorDrop}
                className="rte-content min-h-[280px] p-4 text-sm leading-relaxed focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/30 bg-white"
              />
            </div>
            {bodyImageError && (
              <p role="alert" className="mt-1.5 text-xs text-red-600">
                {bodyImageError}
              </p>
            )}
            <FieldError message={errors.content} />
          </div>

          <div>
            <label htmlFor="blogMetaInput" className="block text-xs font-medium text-slate-600 mb-1">
              توضیحات متا (SEO)
            </label>
            <input
              id="blogMetaInput"
              type="text"
              maxLength={300}
              placeholder="توضیحات برای موتورهای جستجو (حداکثر ۳۰۰ کاراکتر)"
              value={formState.meta_description}
              onChange={(e) => setFormState({ ...formState, meta_description: e.target.value })}
              className="w-full px-3.5 py-2.5 border-2 border-slate-200 rounded-xl text-sm focus:outline-none focus:border-primary"
            />
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <span className="block text-xs font-semibold text-slate-700">وضعیت انتشار</span>
            <div
              className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
              role="radiogroup"
              aria-label="وضعیت انتشار پست"
            >
              {(
                [
                  {
                    value: 'now' as PublishMode,
                    label:
                      editingPostId && editingOriginalStatus === 'published'
                        ? 'منتشرشده'
                        : 'انتشار فوری',
                    desc:
                      editingPostId && editingOriginalStatus === 'published'
                        ? 'نمایش عمومی با تاریخ انتشار فعلی'
                        : 'بلافاصله پس از ذخیره منتشر شود',
                    icon: Send,
                  },
                  {
                    value: 'scheduled' as PublishMode,
                    label: 'زمان‌بندی‌شده',
                    desc: 'انتشار خودکار در تاریخ و ساعت دلخواه',
                    icon: Clock,
                  },
                  {
                    value: 'draft' as PublishMode,
                    label: 'پیش‌نویس',
                    desc: 'ذخیره در پنل بدون نمایش عمومی',
                    icon: FileText,
                  },
                ]
              ).map((option) => {
                const Icon = option.icon;
                const active = formState.publish_mode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      setFormState((prev) => ({
                        ...prev,
                        publish_mode: option.value,
                        published_date:
                          option.value === 'scheduled' && !prev.published_date
                            ? getTomorrowTehranIso()
                            : prev.published_date,
                        published_time:
                          option.value === 'scheduled' && !prev.published_time
                            ? '10:00'
                            : prev.published_time,
                      }));
                      if (errors.published_at) {
                        setErrors((prev) => ({ ...prev, published_at: undefined }));
                      }
                    }}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border-2 text-start transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                      active
                        ? 'border-primary bg-white text-primary shadow-xs'
                        : 'border-slate-200 bg-white/60 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold">{option.label}</div>
                      <div className="text-[11px] font-normal text-slate-500 mt-0.5">
                        {option.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {formState.publish_mode === 'scheduled' && (
              <div className="pt-2 border-t border-slate-200/80 space-y-2">
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_160px] gap-3 items-end">
                  <div>
                    <label
                      htmlFor="blogPublishDatePicker"
                      className="block text-xs font-medium text-slate-600 mb-1"
                    >
                      تاریخ انتشار (شمسی) <span className="text-red-500">*</span>
                    </label>
                    <JalaliDatePicker
                      id="blogPublishDatePicker"
                      value={formState.published_date}
                      hasError={Boolean(errors.published_at)}
                      onChange={(iso) => {
                        setFormState((prev) => ({ ...prev, published_date: iso }));
                        if (errors.published_at) {
                          setErrors((prev) => ({ ...prev, published_at: undefined }));
                        }
                      }}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="blogPublishTimeInput"
                      className="block text-xs font-medium text-slate-600 mb-1"
                    >
                      ساعت انتشار <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="blogPublishTimeInput"
                      type="time"
                      dir="ltr"
                      aria-invalid={Boolean(errors.published_at)}
                      value={formState.published_time}
                      onChange={(e) => {
                        setFormState((prev) => ({ ...prev, published_time: e.target.value }));
                        if (errors.published_at) {
                          setErrors((prev) => ({ ...prev, published_at: undefined }));
                        }
                      }}
                      className={getFieldClass(Boolean(errors.published_at), 'text-center tabular-nums')}
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  مقاله بر اساس ساعت رسمی ایران (تهران) به‌صورت خودکار در وبلاگ و نقشه سایت نمایش داده می‌شود.
                </p>
                <FieldError message={errors.published_at} />
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <ActionButton
              type="submit"
              loading={submitting}
              disabled={uploadingBodyImage}
              loadingText="در حال ذخیره پست..."
              icon={
                formState.publish_mode === 'scheduled' ? (
                  <Clock className="w-4 h-4" />
                ) : (
                  <Save className="w-4 h-4" />
                )
              }
              className="px-6 py-2.5"
            >
              <span>
                {formState.publish_mode === 'scheduled'
                  ? 'زمان‌بندی انتشار'
                  : formState.publish_mode === 'draft'
                    ? 'ذخیره پیش‌نویس'
                    : 'ذخیره پست'}
              </span>
            </ActionButton>
            <ActionButton
              type="button"
              variant="secondary"
              disabled={submitting || uploadingBodyImage}
              onClick={closeEditor}
              icon={<X className="w-4 h-4" />}
              className="px-5 py-2.5"
            >
              <span>انصراف</span>
            </ActionButton>
          </div>
        </form>
      </div>
    );
  }

  const blogColumns: Column<BlogPost>[] = [
    {
      key: 'title',
      header: 'عنوان',
      sortKey: 'title',
      priority: 'primary',
      isMobileTitle: true,
      cellClassName: 'min-w-0',
      cell: (p) => {
        const thumbUrl = resolveEntityImageUrl(p.cover_image);
        return (
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-16 aspect-[16/10] rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0 hidden sm:flex items-center justify-center">
              {thumbUrl ? (
                <img
                  src={thumbUrl}
                  alt=""
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Newspaper className="w-4 h-4 text-slate-400" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-slate-800 whitespace-normal break-words line-clamp-2 max-w-prose">
                {p.title}
              </div>
              {p.excerpt && (
                <div className="text-xs font-normal text-slate-500 whitespace-normal break-words line-clamp-2 max-w-prose mt-0.5">
                  {p.excerpt}
                </div>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: 'author_name',
      header: 'نویسنده',
      priority: 'desktop-only',
      mobileVisible: false,
      headerClassName: 'w-28 xl:w-36',
      cellClassName: 'w-28 xl:w-36 text-slate-600 text-xs font-medium whitespace-normal break-words',
      value: (p) => p.author_name || '',
      cell: (p) => p.author_name || '-',
    },
    {
      key: 'category',
      header: 'دسته‌بندی',
      priority: 'secondary',
      mobileLabel: 'دسته‌بندی',
      headerClassName: 'w-28 xl:w-36',
      cellClassName: 'w-28 xl:w-36 text-slate-600 font-medium whitespace-normal break-words',
      value: (p) => p.category_name || p.category || '',
      cell: (p) => p.category_name || p.category || '-',
    },
    {
      key: 'status',
      header: 'وضعیت',
      sortKey: 'status',
      priority: 'secondary',
      mobileLabel: 'وضعیت',
      headerClassName: 'w-28 xl:w-32',
      cellClassName: 'w-28 xl:w-32',
      cell: (p) => {
        const status = getEffectivePublishStatus(p);
        if (status === 'scheduled') {
          return (
            <Badge variant="warning" size="sm">
              زمان‌بندی‌شده
            </Badge>
          );
        }
        return (
          <Badge variant={status === 'published' ? 'success' : 'neutral'} size="sm">
            {status === 'published' ? 'منتشر شده' : 'پیش‌نویس'}
          </Badge>
        );
      },
    },
    {
      key: 'views',
      header: 'بازدیدها',
      sortKey: 'views',
      priority: 'desktop-only',
      mobileVisible: false,
      headerClassName: 'w-20 xl:w-24 text-center',
      cellClassName: 'w-20 xl:w-24 text-center tabular-nums font-medium text-slate-600',
      cell: (p) => toPersianDigits(p.views || 0),
    },
    {
      key: 'published_at',
      header: 'تاریخ انتشار',
      sortKey: 'published_at',
      priority: 'secondary',
      mobileLabel: 'تاریخ انتشار',
      headerClassName: 'w-32 xl:w-36 text-center',
      cellClassName: 'w-32 xl:w-36 text-center tabular-nums text-slate-500 text-xs',
      value: (p) => {
        if (!p.published_at) return 'پیش‌نویس';
        const { dateLabel, timeLabel } = splitTehranJalaliDateTime(p.published_at, {
          persianDigits: true,
          fallback: '',
        });
        if (!dateLabel) return 'پیش‌نویس';
        return timeLabel ? `${dateLabel} ${timeLabel}` : dateLabel;
      },
      cell: (p) => {
        if (!p.published_at) {
          return (
            <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold">
              پیش‌نویس
            </span>
          );
        }
        const { dateLabel, timeLabel } = splitTehranJalaliDateTime(p.published_at, {
          persianDigits: true,
          fallback: '',
        });
        if (!dateLabel) {
          return (
            <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold">
              پیش‌نویس
            </span>
          );
        }
        const status = getEffectivePublishStatus(p);
        return (
          <div className="flex flex-col items-center gap-0.5 leading-tight">
            <span className={status === 'scheduled' ? 'text-amber-800 font-medium' : ''}>
              {dateLabel}
            </span>
            {timeLabel && (
              <span className="text-[11px] text-slate-400">ساعت {timeLabel}</span>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div id="page-blog" className="space-y-5">
      <div
        className={`flex flex-col sm:flex-row ${hasOuterGroupHeader ? 'justify-end' : 'justify-between'} items-start sm:items-center gap-3`}
      >
        {!hasOuterGroupHeader && (
          <h1 className="text-2xl font-bold text-primary flex items-center gap-2">
            <Newspaper className="w-6 h-6" aria-hidden="true" />
            <span>مدیریت وبلاگ</span>
          </h1>
        )}
        <ActionButton
          type="button"
          onClick={() => openEditor()}
          icon={<Plus className="w-4 h-4" />}
          className="w-full sm:w-auto px-4 py-2.5 whitespace-nowrap"
        >
          <span>افزودن پست</span>
        </ActionButton>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-16 rounded-xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 shadow-xs">
          <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4 text-slate-400">
            <Newspaper className="w-10 h-10" />
          </div>
          <h3 className="text-lg font-bold text-slate-700 mb-2">هیچ پست وبلاگی ثبت نشده</h3>
          <p className="text-sm text-slate-500 mb-6">اولین مقاله آموزشی را در وبلاگ منتشر کنید.</p>
          <ActionButton
            type="button"
            onClick={() => openEditor()}
            icon={<Plus className="w-4 h-4" />}
            className="px-5 py-2.5"
          >
            <span>افزودن پست</span>
          </ActionButton>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <DataTable
            columns={blogColumns}
            data={posts}
            rowKey={(p) => p.id}
            ariaLabel="جدول مقالات وبلاگ"
            sortController={sortCtrl}
            actionsHeader="عملیات"
            actionsHeaderClassName="w-24 text-center"
            actionsCellClassName="w-24 text-center whitespace-nowrap"
            renderActions={(p) => {
              const items: RowActionItem[] = [
                {
                  id: 'delete',
                  label: 'حذف مطلب',
                  icon: Trash2,
                  group: 'danger',
                  onSelect: () => setDeleteTarget(p),
                },
              ];
              return (
                <RowActions
                  primary={{
                    label: 'ویرایش',
                    icon: Pencil,
                    onClick: () => openEditor(p),
                  }}
                  items={items}
                  rowLabel={p.title}
                />
              );
            }}
          />
          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                کل {toPersianDigits(totalRecords)} مطلب • صفحه {toPersianDigits(page)} از{' '}
                {toPersianDigits(totalPages)}
              </span>
              <div className="flex items-center gap-1.5">
                <ActionButton
                  type="button"
                  variant="ghost"
                  disabled={page <= 1 || loading}
                  onClick={() => loadPosts(page - 1)}
                  aria-label="صفحه قبلی"
                  className="min-w-11 min-h-11 md:min-w-0 md:min-h-0 p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                >
                  <ChevronRight className="w-4 h-4" />
                </ActionButton>
                <ActionButton
                  type="button"
                  variant="ghost"
                  disabled={page >= totalPages || loading}
                  onClick={() => loadPosts(page + 1)}
                  aria-label="صفحه بعدی"
                  className="min-w-11 min-h-11 md:min-w-0 md:min-h-0 p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                >
                  <ChevronLeft className="w-4 h-4" />
                </ActionButton>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="حذف پست وبلاگ"
        message={`آیا از حذف پست «${deleteTarget?.title || ''}» اطمینان دارید؟`}
        confirmText="حذف"
        variant="danger"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
