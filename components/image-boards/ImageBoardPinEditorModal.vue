<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { IdeaMediaSource } from '~/types/board';
import { BOARD_IDEA_IMAGE_MAX_BYTES } from '~/utils/boardIdeaImages';
import BoardIdeaImage from '~/components/boards/BoardIdeaImage.vue';

const props = withDefaults(defineProps<{
	errorMessage: string;
	imageError: string;
	imageFileName: string;
	isOpen: boolean;
	isSubmitting: boolean;
	mediaPreviewIdea: IdeaMediaSource | null;
	modalTitle: string;
	secondaryActionLabel?: string | null;
}>(), {
	secondaryActionLabel: null,
});

const emit = defineEmits<{
	close: [];
	'delete-pin': [];
	'save-pin': [];
	'select-image-file': [file: File | null];
}>();

const pinTitle = defineModel<string>('pinTitle', { required: true });
const pinNote = defineModel<string>('pinNote', { required: true });
const pinImageMode = defineModel<'url' | 'upload'>('pinImageMode', { required: true });
const pinImageUrl = defineModel<string>('pinImageUrl', { required: true });
const pinReferenceUrl = defineModel<string>('pinReferenceUrl', { required: true });
const pinTagsInput = defineModel<string>('pinTagsInput', { required: true });

const titleInputRef = ref<HTMLInputElement | null>(null);
const titleId = 'image-board-pin-editor-title';
const descriptionId = 'image-board-pin-editor-description';

const maxUploadSizeMb = BOARD_IDEA_IMAGE_MAX_BYTES / (1024 * 1024);

const focusTitleInput = () => {
	if (!props.isOpen) {
		return;
	}

	void nextTick(() => {
		titleInputRef.value?.focus();
		titleInputRef.value?.select();
	});
};

const requestClose = () => {
	if (props.isSubmitting) {
		return;
	}

	emit('close');
};

const handleWindowKeyDown = (event: KeyboardEvent) => {
	if (!props.isOpen || props.isSubmitting || event.key !== 'Escape') {
		return;
	}

	event.preventDefault();
	requestClose();
};

const handleFileChange = (event: Event) => {
	const input = event.target as HTMLInputElement | null;
	emit('select-image-file', input?.files?.[0] ?? null);

	if (input) {
		input.value = '';
	}
};

onMounted(() => {
	window.addEventListener('keydown', handleWindowKeyDown);
});

onBeforeUnmount(() => {
	window.removeEventListener('keydown', handleWindowKeyDown);
});

watch(
	() => props.isOpen,
	(isOpen) => {
		if (isOpen) {
			focusTitleInput();
		}
	}
);
</script>

<template>
	<Teleport to="body">
		<div
			v-if="isOpen"
			class="fixed inset-0 z-[200] flex items-center justify-center bg-stone-950/45 px-4 py-8 backdrop-blur-sm"
			@click.self="requestClose"
		>
			<div
				class="image-board-panel flex max-h-[calc(100vh-4rem)] w-full max-w-2xl flex-col overflow-hidden"
				role="dialog"
				aria-modal="true"
				:aria-labelledby="titleId"
				aria-describedby="descriptionId"
			>
				<div class="flex items-start justify-between gap-4 border-b border-[color:var(--image-board-outline)] px-6 py-5">
					<div>
						<p class="image-board-kicker">
							Pin editor
						</p>
						<h2 :id="titleId" class="image-board-display mt-2 text-[2rem] leading-none text-[color:var(--image-board-ink)]">
							{{ modalTitle }}
						</h2>
						<p :id="descriptionId" class="mt-3 max-w-xl text-sm leading-6 text-[color:var(--image-board-muted)]">
							Capture a visual reference with a short note, source link, and tags. Pins save as reference cards.
						</p>
					</div>

					<button
						type="button"
						class="image-board-button image-board-button-secondary shrink-0"
						:disabled="isSubmitting"
						@click="requestClose"
					>
						Close
					</button>
				</div>

				<form class="min-h-0 space-y-4 overflow-y-auto px-6 py-5" @submit.prevent="emit('save-pin')">
					<p
						v-if="errorMessage"
						class="rounded-[1.4rem] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
					>
						{{ errorMessage }}
					</p>

					<section class="image-board-card px-4 py-4">
						<p class="image-board-kicker">
							Pin copy
						</p>

						<div class="mt-4 space-y-4">
							<div>
								<label for="pin-title-input" class="image-board-label">
									Title
								</label>
								<input
									id="pin-title-input"
									ref="titleInputRef"
									v-model="pinTitle"
									type="text"
									maxlength="120"
									class="image-board-input"
									:disabled="isSubmitting"
									placeholder="Golden hour cheesecake"
								/>
							</div>

							<div>
								<label for="pin-note-input" class="image-board-label">
									Short note
								</label>
								<textarea
									id="pin-note-input"
									v-model="pinNote"
									rows="4"
									class="image-board-input min-h-28"
									:disabled="isSubmitting"
									placeholder="Why this pin matters, how it feels, or what you want to remember."
								/>
							</div>

							<div>
								<label for="pin-tags-input" class="image-board-label">
									Tags
								</label>
								<input
									id="pin-tags-input"
									v-model="pinTagsInput"
									type="text"
									class="image-board-input"
									:disabled="isSubmitting"
									placeholder="seasonal, editorial, cream, rustic"
								/>
							</div>
						</div>
					</section>

					<section class="image-board-card px-4 py-4">
						<p class="image-board-kicker">
							Image source
						</p>

						<div class="mt-4 space-y-4">
							<div>
								<div class="grid grid-cols-2 gap-2 rounded-[1.4rem] border border-[color:var(--image-board-outline)] bg-white/55 p-1.5">
									<button
										type="button"
										class="rounded-[1rem] px-3 py-2 text-sm font-semibold transition"
										:disabled="isSubmitting"
										:class="pinImageMode === 'url' ? 'bg-[color:var(--image-board-accent)] text-white shadow-sm' : 'text-[color:var(--image-board-muted)] hover:bg-white/80'"
										@click="pinImageMode = 'url'"
									>
										URL
									</button>
									<button
										type="button"
										class="rounded-[1rem] px-3 py-2 text-sm font-semibold transition"
										:disabled="isSubmitting"
										:class="pinImageMode === 'upload' ? 'bg-[color:var(--image-board-accent)] text-white shadow-sm' : 'text-[color:var(--image-board-muted)] hover:bg-white/80'"
										@click="pinImageMode = 'upload'"
									>
										Upload
									</button>
								</div>
							</div>

							<div v-if="pinImageMode === 'url'">
								<label for="pin-image-url-input" class="image-board-label">
									Image URL
								</label>
								<input
									id="pin-image-url-input"
									v-model="pinImageUrl"
									type="url"
									class="image-board-input"
									:disabled="isSubmitting"
									placeholder="https://example.com/image.jpg"
								/>
							</div>

							<div v-else class="space-y-3">
								<label for="pin-image-upload-input" class="image-board-label">
									Upload image
								</label>
								<input
									id="pin-image-upload-input"
									accept="image/*"
									type="file"
									class="image-board-input file:mr-3 file:rounded-full file:border-0 file:bg-[color:var(--image-board-paper-soft)] file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-[color:var(--image-board-ink)] hover:file:bg-white"
									:disabled="isSubmitting"
									@change="handleFileChange"
								/>

								<p class="text-xs leading-5 text-[color:var(--image-board-muted)]">
									Upload JPG, PNG, WEBP, GIF, AVIF, or SVG files up to {{ maxUploadSizeMb }} MB.
								</p>

								<p v-if="imageFileName" class="text-sm text-[color:var(--image-board-muted)]">
									{{ imageFileName }}
								</p>
							</div>

							<div v-if="mediaPreviewIdea" class="mt-1">
								<BoardIdeaImage
									:idea="mediaPreviewIdea"
									:alt="mediaPreviewIdea.title"
									mode="editor"
									:allow-live-preview="false"
									wrapper-class="overflow-hidden rounded-[1.4rem] border border-[color:var(--image-board-outline)] bg-white/70 p-3"
									image-class="h-[240px] w-full rounded-[1.15rem] object-cover"
								/>
							</div>

							<p v-if="imageError" class="text-sm text-red-600">
								{{ imageError }}
							</p>
						</div>
					</section>

					<section class="image-board-card px-4 py-4">
						<p class="image-board-kicker">
							Source link
						</p>

						<div class="mt-4">
							<label for="pin-reference-url-input" class="image-board-label">
								Reference URL
							</label>
							<input
								id="pin-reference-url-input"
								v-model="pinReferenceUrl"
								type="url"
								class="image-board-input"
								:disabled="isSubmitting"
								placeholder="https://..."
							/>
						</div>
					</section>

					<div class="flex flex-col gap-2 pt-2 sm:flex-row">
						<button
							type="button"
							class="image-board-button image-board-button-secondary justify-center"
							:disabled="isSubmitting"
							@click="requestClose"
						>
							Cancel
						</button>

						<button
							type="submit"
							class="image-board-button image-board-button-primary flex-1 justify-center"
							:disabled="isSubmitting"
						>
							{{ isSubmitting ? 'Saving...' : 'Save pin' }}
						</button>

						<button
							v-if="secondaryActionLabel"
							type="button"
							class="image-board-button image-board-button-danger justify-center"
							:disabled="isSubmitting"
							@click="emit('delete-pin')"
						>
							{{ secondaryActionLabel }}
						</button>
					</div>
				</form>
			</div>
		</div>
	</Teleport>
</template>
