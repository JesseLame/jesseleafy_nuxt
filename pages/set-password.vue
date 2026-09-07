<script setup lang="ts">
import { computed, ref } from 'vue';

useSeoMeta({
	title: "Set Password - Jesse's Leafy Feasts",
	description: 'Complete your invite or reset your password for Jesse\'s Leafy Feasts.',
});

type PasswordMode = 'invite' | 'recovery' | 'generic';

const route = useRoute();

const password = ref('');
const confirmPassword = ref('');
const errorMessage = ref('');
const isSubmitting = ref(false);

const { session, isLoading, updatePassword } = useAuth();

const mode = computed<PasswordMode>(() => {
	const rawMode = Array.isArray(route.query.mode) ? route.query.mode[0] : route.query.mode;

	if (rawMode === 'invite' || rawMode === 'recovery') {
		return rawMode;
	}

	return 'generic';
});

const pageCopy = computed(() => {
	if (mode.value === 'invite') {
		return {
			title: 'Create your password',
			description: 'Your invite link is ready. Choose a password to finish setting up your account.',
			buttonLabel: 'Set password',
		};
	}

	if (mode.value === 'recovery') {
		return {
			title: 'Reset your password',
			description: 'Choose a new password for your existing account.',
			buttonLabel: 'Update password',
		};
	}

	return {
		title: 'Set your password',
		description: 'Choose a password to continue with your account.',
		buttonLabel: 'Save password',
	};
});

const hasSession = computed(() => Boolean(session.value));
const canShowForm = computed(() => !isLoading.value && hasSession.value);
const showInvalidLinkState = computed(() => !isLoading.value && !hasSession.value);

const handleSubmit = async () => {
	errorMessage.value = '';

	if (!password.value || !confirmPassword.value) {
		errorMessage.value = 'Please fill in both password fields.';
		return;
	}

	if (password.value !== confirmPassword.value) {
		errorMessage.value = 'Passwords do not match.';
		return;
	}

	isSubmitting.value = true;

	try {
		await updatePassword(password.value);
		await navigateTo('/', { replace: true });
	} catch (error) {
		errorMessage.value = error instanceof Error ? error.message : 'Unable to update your password right now.';
	} finally {
		isSubmitting.value = false;
	}
};
</script>

<template>
	<div class="flex items-start justify-center px-1 py-6 sm:py-10">
		<div class="sk-panel w-full max-w-md sm:p-9">
			<h1 class="sk-display mb-3 text-4xl">
				{{ pageCopy.title }}
			</h1>
			<p class="sk-prose mb-6">
				{{ pageCopy.description }}
			</p>

			<div v-if="isLoading" class="sk-hand text-sm" style="color: var(--sk-ink-soft)">
				Checking your link...
			</div>

			<form v-else-if="canShowForm" class="space-y-4" @submit.prevent="handleSubmit">
				<div>
					<label for="new-password" class="sk-label mb-1">New password</label>
					<input
						id="new-password"
						v-model="password"
						type="password"
						autocomplete="new-password"
						required
						class="sk-input"
						placeholder="Enter your new password"
					/>
				</div>

				<div>
					<label for="confirm-password" class="sk-label mb-1">Confirm password</label>
					<input
						id="confirm-password"
						v-model="confirmPassword"
						type="password"
						autocomplete="new-password"
						required
						class="sk-input"
						placeholder="Re-enter your new password"
					/>
				</div>

				<p v-if="errorMessage" class="sk-hand text-sm" style="color: var(--sk-berry)">
					{{ errorMessage }}
				</p>

				<button
					type="submit"
					:disabled="isSubmitting"
					class="sk-btn sk-btn-primary w-full"
				>
					{{ isSubmitting ? 'Saving...' : pageCopy.buttonLabel }}
				</button>
			</form>

			<div v-else-if="showInvalidLinkState" class="space-y-4">
				<p class="sk-hand text-sm" style="color: var(--sk-berry)">
					This link is invalid or has expired. Request a new invite or password reset email to continue.
				</p>
				<NuxtLink
					to="/login"
					class="sk-btn sk-btn-primary"
				>
					Back to login
				</NuxtLink>
			</div>
		</div>
	</div>
</template>
