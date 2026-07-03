<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import type { Board, BoardIdeaUploadImage, BoardIdeaVideoReference, BoardItemWithIdea, IdeaMediaSource } from '~/types/board';
import {
	BOARD_IMAGE_CARD_HEIGHT,
	BOARD_IMAGE_CARD_WIDTH,
	BOARD_IDEA_IMAGE_MAX_BYTES,
	getBoardIdeaUploadFileName,
	getBoardIdeaUploadImage,
	withBoardIdeaUploadImage,
} from '~/utils/boardIdeaImages';
import { parseBoardTags } from '~/utils/board';
import { sortImageBoardItemsNewestFirst } from '~/utils/imageBoards';
import {
	getBoardIdeaVideoReference,
	parseBoardIdeaVideoReferenceUrl,
	withBoardIdeaVideoReference,
} from '~/utils/boardIdeaVideos';
import ImageBoardHeader from '~/components/image-boards/ImageBoardHeader.vue';
import ImageBoardPinCard from '~/components/image-boards/ImageBoardPinCard.vue';
import ImageBoardPinEditorModal from '~/components/image-boards/ImageBoardPinEditorModal.vue';

const route = useRoute();
const { user, isAuthenticated, isLoading } = useAuth();
const {
	addIdeaToBoard,
	createIdea,
	deleteIdea,
	deleteBoard,
	deleteBoardItems,
	loadBoardSnapshot,
	updateBoard,
	updateIdea,
} = useBoards();
const {
	deleteIdeaImageUpload,
	importIdeaImageUrl,
	resolveIdeaImageUrl,
	uploadIdeaImage,
} = useBoardIdeaImages();
const { resolveIdeaVideoReference } = useBoardIdeaVideos();

const boardId = computed(() => {
	const value = route.params.id;
	return Array.isArray(value) ? value[0] ?? '' : String(value ?? '');
});

const board = ref<Board | null>(null);
const boardItems = ref<BoardItemWithIdea[]>([]);
const pageError = ref('');
const loadingBoard = ref(false);
const isEditingBoard = ref(false);
const isSavingBoard = ref(false);
const isDeletingBoard = ref(false);
const boardTitleDraft = ref('');
const boardDescriptionDraft = ref('');

const isPinEditorOpen = ref(false);
const isSavingPin = ref(false);
const isDeletingPin = ref(false);
const editingPinBoardItemId = ref<string | null>(null);
const pinTitle = ref('');
const pinNote = ref('');
const pinReferenceUrl = ref('');
const pinTagsInput = ref('');
const pinImageMode = ref<'url' | 'upload'>('url');
const pinImageUrl = ref('');
const pinImagePreviewUrl = ref('');
const pinImageFileName = ref('');
const pinImageError = ref('');
const pinExistingUploadImage = ref<BoardIdeaUploadImage | null>(null);
const pinSelectedImageFile = shallowRef<File | null>(null);
const pinPreviewObjectUrl = ref<string | null>(null);
const pinPreviewRequestId = ref(0);
const pinResolvedVideoReference = ref<BoardIdeaVideoReference | null>(null);
const pinVideoReferenceRequestId = ref(0);

const boardReady = computed(() => Boolean(board.value));
const boardItemsNewestFirst = computed(() =>
	sortImageBoardItemsNewestFirst(boardItems.value).filter((boardItem) => Boolean(boardItem.idea))
);
const pinCount = computed(() => boardItemsNewestFirst.value.length);

const pinPreviewMedia = computed<IdeaMediaSource | null>(() => {
	const referenceUrl = pinReferenceUrl.value.trim() || null;
	const previewImageUrl = pinImageMode.value === 'url'
		? pinImagePreviewUrl.value.trim() || pinImageUrl.value.trim() || null
		: pinSelectedImageFile.value
			? pinImagePreviewUrl.value.trim() || null
			: null;
	const previewUploadImage = pinImageMode.value === 'upload' && !pinSelectedImageFile.value
		? pinExistingUploadImage.value
		: null;
	const parsedVideoReference = parseBoardIdeaVideoReferenceUrl(referenceUrl);
	let metadata = withBoardIdeaUploadImage({}, previewUploadImage);

	if (parsedVideoReference && pinResolvedVideoReference.value) {
		metadata = withBoardIdeaVideoReference(metadata, pinResolvedVideoReference.value);
	}

	const hasVideoPreview = Boolean(parsedVideoReference && pinResolvedVideoReference.value);

	if (!previewImageUrl && !previewUploadImage && !hasVideoPreview) {
		return null;
	}

	return {
		title: pinTitle.value.trim() || 'Pin preview',
		image_url: previewImageUrl,
		reference_url: referenceUrl,
		metadata,
	};
});

watch(
	() => pinReferenceUrl.value,
	async (referenceUrl) => {
		const parsed = parseBoardIdeaVideoReferenceUrl(referenceUrl.trim());

		if (!parsed) {
			pinVideoReferenceRequestId.value += 1;
			pinResolvedVideoReference.value = null;
			return;
		}

		const current = pinResolvedVideoReference.value;

		if (current && current.provider === parsed.provider && current.videoId === parsed.videoId) {
			return;
		}

		pinVideoReferenceRequestId.value += 1;
		const activeRequestId = pinVideoReferenceRequestId.value;

		try {
			const resolved = await resolveIdeaVideoReference(referenceUrl.trim());

			if (activeRequestId === pinVideoReferenceRequestId.value) {
				pinResolvedVideoReference.value = resolved;
			}
		} catch {
			if (activeRequestId === pinVideoReferenceRequestId.value) {
				pinResolvedVideoReference.value = null;
			}
		}
	}
);

const pinModalTitle = computed(() => {
	if (editingPinBoardItemId.value) {
		return pinTitle.value.trim() ? `Edit "${pinTitle.value.trim()}"` : 'Edit pin';
	}

	return 'Add a pin';
});

const pinSecondaryActionLabel = computed(() => {
	if (!editingPinBoardItemId.value) {
		return null;
	}

	return isDeletingPin.value ? 'Deleting pin...' : 'Delete pin';
});

const syncBoardDrafts = (nextBoard: Board | null) => {
	boardTitleDraft.value = nextBoard?.title ?? '';
	boardDescriptionDraft.value = nextBoard?.description ?? '';
};

const revokePinPreviewObjectUrl = () => {
	if (pinPreviewObjectUrl.value?.startsWith('blob:')) {
		URL.revokeObjectURL(pinPreviewObjectUrl.value);
	}

	pinPreviewObjectUrl.value = null;
};

const syncPinImagePreview = async () => {
	if (!import.meta.client) {
		return;
	}

	const activeRequestId = ++pinPreviewRequestId.value;
	pinImageError.value = '';

	if (pinImageMode.value === 'url') {
		revokePinPreviewObjectUrl();
		pinImagePreviewUrl.value = pinImageUrl.value.trim();
		pinImageFileName.value = '';
		return;
	}

	if (pinSelectedImageFile.value) {
		revokePinPreviewObjectUrl();
		const objectUrl = URL.createObjectURL(pinSelectedImageFile.value);

		if (activeRequestId !== pinPreviewRequestId.value) {
			URL.revokeObjectURL(objectUrl);
			return;
		}

		pinPreviewObjectUrl.value = objectUrl;
		pinImagePreviewUrl.value = objectUrl;
		pinImageFileName.value = pinSelectedImageFile.value.name;
		return;
	}

	revokePinPreviewObjectUrl();

	if (!pinExistingUploadImage.value) {
		pinImagePreviewUrl.value = '';
		pinImageFileName.value = '';
		return;
	}

	pinImageFileName.value = getBoardIdeaUploadFileName(pinExistingUploadImage.value);

	try {
		const previewUrl = await resolveIdeaImageUrl({
			image_url: null,
			metadata: withBoardIdeaUploadImage({}, pinExistingUploadImage.value),
		});

		if (activeRequestId !== pinPreviewRequestId.value) {
			return;
		}

		pinImagePreviewUrl.value = previewUrl ?? '';
	} catch {
		if (activeRequestId !== pinPreviewRequestId.value) {
			return;
		}

		pinImagePreviewUrl.value = '';
		pinImageError.value = 'Unable to load the uploaded image preview right now.';
	}
};

const resetPinForm = () => {
	pinPreviewRequestId.value += 1;
	editingPinBoardItemId.value = null;
	pinTitle.value = '';
	pinNote.value = '';
	pinReferenceUrl.value = '';
	pinTagsInput.value = '';
	pinImageMode.value = 'url';
	pinImageUrl.value = '';
	pinImagePreviewUrl.value = '';
	pinImageFileName.value = '';
	pinImageError.value = '';
	pinExistingUploadImage.value = null;
	pinSelectedImageFile.value = null;
	pinVideoReferenceRequestId.value += 1;
	pinResolvedVideoReference.value = null;
	revokePinPreviewObjectUrl();
};

const openNewPinEditor = () => {
	resetPinForm();
	pageError.value = '';
	isPinEditorOpen.value = true;
};

const populatePinForm = (boardItem: BoardItemWithIdea) => {
	const idea = boardItem.idea;

	if (!idea) {
		pageError.value = 'Unable to edit that pin right now.';
		return;
	}

	editingPinBoardItemId.value = boardItem.id;
	pageError.value = '';
	pinTitle.value = idea.title;
	pinNote.value = idea.description ?? '';
	pinReferenceUrl.value = idea.reference_url ?? '';
	pinResolvedVideoReference.value = getBoardIdeaVideoReference(idea.metadata);
	pinTagsInput.value = idea.tags.join(', ');
	pinImageError.value = '';
	pinSelectedImageFile.value = null;
	pinExistingUploadImage.value = getBoardIdeaUploadImage(idea.metadata);
	pinImageMode.value = pinExistingUploadImage.value ? 'upload' : 'url';
	pinImageUrl.value = idea.image_url ?? '';
	isPinEditorOpen.value = true;
	void syncPinImagePreview();
};

const openPinEditor = (boardItem: BoardItemWithIdea) => {
	populatePinForm(boardItem);
};

const closePinEditor = (force = false) => {
	if (!force && (isSavingPin.value || isDeletingPin.value)) {
		return;
	}

	isPinEditorOpen.value = false;
	resetPinForm();
};

const handlePinImageFileSelected = (file: File | null) => {
	pinImageError.value = '';

	if (!file) {
		pinSelectedImageFile.value = null;
		void syncPinImagePreview();
		return;
	}

	if (!file.type.startsWith('image/')) {
		pinImageError.value = 'Choose an image file.';
		return;
	}

	if (file.size > BOARD_IDEA_IMAGE_MAX_BYTES) {
		pinImageError.value = 'Images must be 5 MB or smaller.';
		return;
	}

	pinSelectedImageFile.value = file;
	pinImageMode.value = 'upload';
	void syncPinImagePreview();
};

const loadBoardData = async () => {
	if (!boardId.value) {
		return;
	}

	loadingBoard.value = true;
	pageError.value = '';
	board.value = null;
	boardItems.value = [];
	syncBoardDrafts(null);

	try {
		const snapshot = await loadBoardSnapshot(boardId.value);
		board.value = snapshot.board;
		boardItems.value = snapshot.boardItems;
		syncBoardDrafts(snapshot.board);
	} catch (error) {
		pageError.value = error instanceof Error ? error.message : 'Unable to load this image board right now.';
	} finally {
		loadingBoard.value = false;
	}
};

const handleStartBoardEditing = () => {
	syncBoardDrafts(board.value);
	isEditingBoard.value = true;
	pageError.value = '';
};

const handleCancelBoardEditing = () => {
	syncBoardDrafts(board.value);
	isEditingBoard.value = false;
	pageError.value = '';
};

const handleSaveBoard = async () => {
	if (!board.value || !boardId.value) {
		pageError.value = 'Unable to save this board right now.';
		return;
	}

	if (!boardTitleDraft.value.trim()) {
		pageError.value = 'Boards need a title.';
		return;
	}

	pageError.value = '';
	isSavingBoard.value = true;

	try {
		const updatedBoard = await updateBoard(boardId.value, {
			title: boardTitleDraft.value,
			description: boardDescriptionDraft.value,
		});

		board.value = updatedBoard;
		syncBoardDrafts(updatedBoard);
		isEditingBoard.value = false;
	} catch (error) {
		pageError.value = error instanceof Error ? error.message : 'Unable to save this board right now.';
	} finally {
		isSavingBoard.value = false;
	}
};

const handleDeleteBoard = async () => {
	if (!board.value || !boardId.value) {
		pageError.value = 'Unable to delete this board right now.';
		return;
	}

	const confirmed = window.confirm(`Delete "${board.value.title}" permanently? This removes the board and its pins from the feed.`);

	if (!confirmed) {
		return;
	}

	pageError.value = '';
	isDeletingBoard.value = true;

	try {
		await deleteBoard(boardId.value);
		await navigateTo('/image-boards?deleted=1', { replace: true });
	} catch (error) {
		pageError.value = error instanceof Error ? error.message : 'Unable to delete this board right now.';
	} finally {
		isDeletingBoard.value = false;
	}
};

const handleSavePin = async () => {
	pageError.value = '';

	if (!board.value || !boardId.value) {
		pageError.value = 'Unable to save this pin right now.';
		return;
	}

	if (!pinTitle.value.trim()) {
		pageError.value = 'Pins need a title.';
		return;
	}

	if (pinImageError.value) {
		pageError.value = pinImageError.value;
		return;
	}

	const existingBoardItem = editingPinBoardItemId.value
		? boardItems.value.find((boardItem) => boardItem.id === editingPinBoardItemId.value) ?? null
		: null;
	const existingIdea = existingBoardItem?.idea ?? null;

	if (editingPinBoardItemId.value && !existingIdea) {
		pageError.value = 'Unable to find that pin right now.';
		return;
	}

	isSavingPin.value = true;

	const existingUploadImage = getBoardIdeaUploadImage(existingIdea?.metadata);
	const existingDirectImageUrl = existingIdea?.image_url?.trim() || null;
	let nextImageUrl: string | null = null;
	let nextMetadata = withBoardIdeaUploadImage(existingIdea?.metadata, existingUploadImage);
	let uploadedImageForRollback: BoardIdeaUploadImage | null = null;
	let previousUploadImageToDelete: BoardIdeaUploadImage | null = null;
	let nextUploadImage: BoardIdeaUploadImage | null = existingUploadImage;
	let createdIdeaId: string | null = null;

	const trimmedReferenceUrl = pinReferenceUrl.value.trim();
	const parsedVideoReference = parseBoardIdeaVideoReferenceUrl(trimmedReferenceUrl);

	try {
		if (pinImageMode.value === 'url') {
			const directImageUrl = pinImageUrl.value.trim();

			if (!directImageUrl) {
				if (!parsedVideoReference) {
					throw new Error('Add an image URL or a video link before saving this pin.');
				}

				nextImageUrl = null;
				nextMetadata = withBoardIdeaUploadImage(existingIdea?.metadata, null);
				nextUploadImage = null;
			} else if (existingIdea && directImageUrl === existingDirectImageUrl && !existingUploadImage) {
				nextImageUrl = directImageUrl;
				nextMetadata = withBoardIdeaUploadImage(existingIdea.metadata, null);
			} else {
				const importedImage = await importIdeaImageUrl(directImageUrl);
				uploadedImageForRollback = importedImage;
				nextImageUrl = null;
				nextMetadata = withBoardIdeaUploadImage(existingIdea?.metadata, importedImage);
				nextUploadImage = importedImage;
				previousUploadImageToDelete = existingUploadImage;
			}
		} else if (pinSelectedImageFile.value) {
			if (!user.value?.id) {
				throw new Error('You need to be logged in to upload pin images.');
			}

			const uploadedImage = await uploadIdeaImage(pinSelectedImageFile.value, user.value.id);
			uploadedImageForRollback = uploadedImage;
			nextImageUrl = null;
			nextMetadata = withBoardIdeaUploadImage(existingIdea?.metadata, uploadedImage);
			nextUploadImage = uploadedImage;
			previousUploadImageToDelete = existingUploadImage;
		} else if (existingUploadImage) {
			nextImageUrl = null;
			nextMetadata = withBoardIdeaUploadImage(existingIdea?.metadata, existingUploadImage);
		} else if (parsedVideoReference) {
			nextImageUrl = null;
			nextMetadata = withBoardIdeaUploadImage(existingIdea?.metadata, null);
			nextUploadImage = null;
		} else {
			throw new Error('Choose an image file or add a video link before saving this pin.');
		}

		if (parsedVideoReference) {
			const storedVideoReference = getBoardIdeaVideoReference(existingIdea?.metadata);
			const reusableVideoReference =
				storedVideoReference
				&& storedVideoReference.provider === parsedVideoReference.provider
				&& storedVideoReference.videoId === parsedVideoReference.videoId
					? storedVideoReference
					: null;
			const resolvedVideoReference = reusableVideoReference ?? await resolveIdeaVideoReference(trimmedReferenceUrl);
			nextMetadata = withBoardIdeaVideoReference(nextMetadata, resolvedVideoReference);
		} else {
			nextMetadata = withBoardIdeaVideoReference(nextMetadata, null);
		}

		if (editingPinBoardItemId.value && existingIdea) {
			const updatedIdea = await updateIdea(existingIdea.id, {
				title: pinTitle.value.trim(),
				type: 'reference',
				description: pinNote.value.trim() || null,
				image_url: nextImageUrl,
				reference_url: pinReferenceUrl.value.trim() || null,
				metadata: nextMetadata,
				notes: null,
				tags: parseBoardTags(pinTagsInput.value),
			});

			boardItems.value = boardItems.value.map((boardItem) =>
				boardItem.id === editingPinBoardItemId.value
					? { ...boardItem, idea: updatedIdea }
					: boardItem
			);
		} else {
			const createdIdea = await createIdea({
				title: pinTitle.value.trim(),
				type: 'reference',
				description: pinNote.value.trim() || null,
				image_url: nextImageUrl,
				reference_url: pinReferenceUrl.value.trim() || null,
				metadata: nextMetadata,
				notes: null,
				tags: parseBoardTags(pinTagsInput.value),
			});
			createdIdeaId = createdIdea.id;

			const createdBoardItem = await addIdeaToBoard(boardId.value, createdIdea.id, {
				width: BOARD_IMAGE_CARD_WIDTH,
				height: BOARD_IMAGE_CARD_HEIGHT,
			});

			boardItems.value = [createdBoardItem, ...boardItems.value];
		}

		uploadedImageForRollback = null;

		if (
			previousUploadImageToDelete
			&& nextUploadImage
			&& previousUploadImageToDelete.path !== nextUploadImage.path
		) {
			try {
				await deleteIdeaImageUpload(previousUploadImageToDelete);
			} catch {
				pageError.value = 'Pin saved, but the previous uploaded image could not be cleaned up.';
			}
		}

		closePinEditor(true);
	} catch (error) {
		if (uploadedImageForRollback) {
			try {
				await deleteIdeaImageUpload(uploadedImageForRollback);
			} catch {
				// Leave the save error visible if cleanup fails.
			}
		}

		if (createdIdeaId) {
			try {
				await deleteIdea(createdIdeaId);
			} catch {
				// Leave the original save error visible if cleanup fails.
			}
		}

		pageError.value = error instanceof Error ? error.message : 'Unable to save that pin right now.';
	} finally {
		isSavingPin.value = false;
	}
};

const handleDeletePin = async () => {
	if (!editingPinBoardItemId.value) {
		pageError.value = 'Select a pin before deleting it.';
		return;
	}

	const currentBoardItem = boardItems.value.find((boardItem) => boardItem.id === editingPinBoardItemId.value);
	const ideaTitle = currentBoardItem?.idea?.title || 'this pin';
	const confirmed = window.confirm(`Delete "${ideaTitle}" from this board? The pin will disappear from the feed.`);

	if (!confirmed) {
		return;
	}

	pageError.value = '';
	isDeletingPin.value = true;

	try {
		const removedBoardItemId = editingPinBoardItemId.value;
		await deleteBoardItems([removedBoardItemId]);
		boardItems.value = boardItems.value.filter((boardItem) => boardItem.id !== removedBoardItemId);
		closePinEditor(true);
	} catch (error) {
		pageError.value = error instanceof Error ? error.message : 'Unable to delete that pin right now.';
	} finally {
		isDeletingPin.value = false;
	}
};

watch(
	[isLoading, isAuthenticated, boardId],
	async ([loading, authenticated]) => {
		if (loading) {
			return;
		}

		if (!authenticated) {
			const redirectTarget = encodeURIComponent(route.fullPath || `/image-boards/${boardId.value}`);
			await navigateTo(`/login?redirect=${redirectTarget}`, { replace: true });
			return;
		}

		await loadBoardData();
	},
	{ immediate: true }
);

watch(
	() => [pinImageMode.value, pinImageUrl.value, pinSelectedImageFile.value, pinExistingUploadImage.value],
	() => {
		void syncPinImagePreview();
	},
	{ deep: true, immediate: true }
);

watch(
	() => board.value,
	(nextBoard) => {
		if (nextBoard) {
			syncBoardDrafts(nextBoard);
		}
	}
);

onBeforeUnmount(() => {
	revokePinPreviewObjectUrl();
});

useSeoMeta({
	title: () => (board.value ? `${board.value.title} - Image Boards - Jesse's Leafy Feasts` : 'Image Board - Jesse\'s Leafy Feasts'),
	description: () => board.value?.description || 'A visual pin feed for reference images, source links, and short notes.',
});
</script>

<template>
	<div class="image-board-studio image-board-studio-page mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6">
		<ImageBoardHeader
			v-model:board-title="boardTitleDraft"
			v-model:board-description="boardDescriptionDraft"
			:board="board"
			:is-editing-board="isEditingBoard"
			:is-deleting-board="isDeletingBoard"
			:is-saving-board="isSavingBoard"
			:loading-board="loadingBoard"
			:pin-count="pinCount"
			@add-pin="openNewPinEditor"
			@cancel-editing="handleCancelBoardEditing"
			@delete-board="handleDeleteBoard"
			@refresh="loadBoardData"
			@save-board="handleSaveBoard"
			@start-editing="handleStartBoardEditing"
		/>

		<p v-if="pageError" class="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
			{{ pageError }}
		</p>

		<div v-if="isLoading || loadingBoard" class="image-board-empty px-6 py-12 text-center">
			Loading image board...
		</div>

			<div v-else-if="!boardReady" class="image-board-empty px-6 py-12 text-center">
			<h2 class="image-board-display text-2xl leading-tight text-[color:var(--image-board-ink)]">
				Image board not found
			</h2>
			<p class="mt-3 text-sm leading-6">
				This board may have been removed, or you may not have access to it.
			</p>
		</div>

		<div v-else>
			<div v-if="boardItemsNewestFirst.length" class="image-board-masonry columns-1 sm:columns-2 xl:columns-3">
				<ImageBoardPinCard
					v-for="boardItem in boardItemsNewestFirst"
					:key="boardItem.id"
					:board-item="boardItem"
					@edit="openPinEditor(boardItem)"
				/>
			</div>

			<div v-else class="image-board-empty mt-6">
				<h2 class="image-board-display text-2xl leading-tight text-[color:var(--image-board-ink)]">
					No pins yet
				</h2>
				<p class="mt-3 text-sm leading-6">
					Add the first pin to turn this board into a visual reference wall.
				</p>
				<div class="mt-5">
					<button
						type="button"
						class="image-board-button image-board-button-primary"
						@click="openNewPinEditor"
					>
						Add pin
					</button>
				</div>
			</div>
		</div>

		<ImageBoardPinEditorModal
			v-model:pin-title="pinTitle"
			v-model:pin-note="pinNote"
			v-model:pin-image-mode="pinImageMode"
			v-model:pin-image-url="pinImageUrl"
			v-model:pin-reference-url="pinReferenceUrl"
			v-model:pin-tags-input="pinTagsInput"
			:error-message="pageError"
			:image-error="pinImageError"
			:image-file-name="pinImageFileName"
			:is-open="isPinEditorOpen"
			:is-submitting="isSavingPin || isDeletingPin"
			:media-preview-idea="pinPreviewMedia"
			:modal-title="pinModalTitle"
			:secondary-action-label="pinSecondaryActionLabel"
			@close="closePinEditor"
			@delete-pin="handleDeletePin"
			@save-pin="handleSavePin"
			@select-image-file="handlePinImageFileSelected"
		/>
	</div>
</template>
