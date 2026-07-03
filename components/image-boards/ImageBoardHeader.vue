<script setup lang="ts">
import type { Board } from '~/types/board';

const boardTitle = defineModel<string>('boardTitle', { required: true });
const boardDescription = defineModel<string>('boardDescription', { required: true });

defineProps<{
	board: Board | null;
	isEditingBoard: boolean;
	isDeletingBoard: boolean;
	isSavingBoard: boolean;
	loadingBoard: boolean;
	pinCount: number;
}>();

const emit = defineEmits<{
	'add-pin': [];
	'cancel-editing': [];
	'delete-board': [];
	refresh: [];
	'save-board': [];
	'start-editing': [];
}>();
</script>

<template>
	<form class="image-board-panel flex flex-wrap items-start justify-between gap-5 px-6 py-6" @submit.prevent="emit('save-board')">
		<div class="min-w-0 flex-1">
			<div class="flex flex-wrap items-center gap-3">
				<NuxtLink to="/image-boards" class="image-board-button image-board-button-ghost">
					Back to image boards
				</NuxtLink>
				<span class="image-board-pill">
					Pin feed
				</span>
			</div>

			<div v-if="isEditingBoard" class="mt-5 max-w-3xl space-y-4">
				<div>
					<label for="image-board-title" class="image-board-label">
						Board name
					</label>
					<input
						id="image-board-title"
						v-model="boardTitle"
						type="text"
						maxlength="120"
						class="image-board-input mt-1 w-full"
						:disabled="loadingBoard || isSavingBoard || isDeletingBoard"
						placeholder="Board title"
					/>
				</div>

				<div>
					<label for="image-board-description" class="image-board-label">
						Description
					</label>
					<textarea
						id="image-board-description"
						v-model="boardDescription"
						rows="4"
						class="image-board-input mt-1 min-h-28 w-full"
						:disabled="loadingBoard || isSavingBoard || isDeletingBoard"
						placeholder="What are you collecting here?"
					/>
				</div>
			</div>

			<template v-else>
				<p class="image-board-kicker mt-5">
					Image board
				</p>
				<h1 class="image-board-display mt-3 text-4xl leading-none text-[color:var(--image-board-ink)] sm:text-[3.35rem]">
					{{ board?.title || 'Image board' }}
				</h1>
				<p class="mt-4 max-w-3xl text-sm leading-6 text-[color:var(--image-board-muted)] sm:text-base">
					{{ board?.description || 'A visual pin feed for references, source links, and short notes.' }}
				</p>

				<div class="mt-5 flex flex-wrap gap-2">
					<span class="image-board-pill">
						{{ pinCount }} pins
					</span>
					<span class="image-board-pill">
						Newest first
					</span>
					<span class="image-board-pill">
						Pin cards
					</span>
				</div>
			</template>
		</div>

		<div class="flex flex-wrap items-center gap-2">
			<button
				type="button"
				class="image-board-button image-board-button-secondary"
				:disabled="loadingBoard || isDeletingBoard || isSavingBoard"
				@click="emit('refresh')"
			>
				Refresh board
			</button>

			<template v-if="board && isEditingBoard">
				<button
					type="button"
					class="image-board-button image-board-button-secondary"
					:disabled="isSavingBoard || isDeletingBoard"
					@click="emit('cancel-editing')"
				>
					Cancel
				</button>

				<button
					type="submit"
					class="image-board-button image-board-button-primary"
					:disabled="loadingBoard || isSavingBoard || isDeletingBoard"
				>
					{{ isSavingBoard ? 'Saving changes...' : 'Save changes' }}
				</button>
			</template>

			<template v-else-if="board">
				<button
					type="button"
					class="image-board-button image-board-button-primary"
					:disabled="loadingBoard || isDeletingBoard || isSavingBoard"
					@click="emit('add-pin')"
				>
					Add pin
				</button>

				<button
					type="button"
					class="image-board-button image-board-button-secondary"
					:disabled="loadingBoard || isDeletingBoard || isSavingBoard"
					@click="emit('start-editing')"
				>
					Edit board
				</button>
			</template>

			<button
				v-if="board"
				type="button"
				class="image-board-button image-board-button-danger"
				:disabled="loadingBoard || isDeletingBoard || isSavingBoard"
				@click="emit('delete-board')"
			>
				{{ isDeletingBoard ? 'Deleting board...' : 'Delete board' }}
			</button>
		</div>
	</form>
</template>
