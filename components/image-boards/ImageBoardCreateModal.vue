<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps<{
	errorMessage: string;
	isOpen: boolean;
	isSubmitting: boolean;
}>();

const emit = defineEmits<{
	close: [];
	submit: [];
}>();

const boardTitle = defineModel<string>('boardTitle', { required: true });
const boardDescription = defineModel<string>('boardDescription', { required: true });

const titleInputRef = ref<HTMLInputElement | null>(null);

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
				class="image-board-panel w-full max-w-xl overflow-hidden"
				role="dialog"
				aria-modal="true"
				aria-labelledby="create-image-board-title"
				aria-describedby="create-image-board-description"
			>
				<div class="flex items-start justify-between gap-4 border-b border-[color:var(--image-board-outline)] px-6 py-5">
					<div>
						<p class="image-board-kicker">
							Image boards
						</p>
						<h2 id="create-image-board-title" class="image-board-display mt-2 text-[2rem] leading-none text-[color:var(--image-board-ink)]">
							Create a new image board
						</h2>
						<p id="create-image-board-description" class="mt-3 max-w-lg text-sm leading-6 text-[color:var(--image-board-muted)]">
							Start a visual pin feed for references, screenshots, inspiration, and source links.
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

				<form class="space-y-4 px-6 py-5" @submit.prevent="emit('submit')">
					<p
						v-if="errorMessage"
						class="rounded-[1.4rem] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
					>
						{{ errorMessage }}
					</p>

					<div>
						<label for="create-image-board-title-input" class="image-board-label">
							Title
						</label>
						<input
							id="create-image-board-title-input"
							ref="titleInputRef"
							v-model="boardTitle"
							type="text"
							maxlength="120"
							class="image-board-input mt-1 w-full"
							:disabled="isSubmitting"
							placeholder="Wedding moodboard"
						/>
					</div>

					<div>
						<label for="create-image-board-description-input" class="image-board-label">
							Description
						</label>
						<textarea
							id="create-image-board-description-input"
							v-model="boardDescription"
							rows="5"
							class="image-board-input mt-1 min-h-32 w-full"
							:disabled="isSubmitting"
							placeholder="Collect visual references, notes, and source links in one place."
						/>
					</div>

					<div class="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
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
							class="image-board-button image-board-button-primary justify-center"
							:disabled="isSubmitting"
						>
							{{ isSubmitting ? 'Creating board...' : 'Create and open board' }}
						</button>
					</div>
				</form>
			</div>
		</div>
	</Teleport>
</template>
