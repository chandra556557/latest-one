#!/usr/bin/env node

/**
 * Chrome Extension Manifest Validator
 * Validates manifest.json for Chrome extension compliance
 */

const fs = require('fs');
const path = require('path');

class ManifestValidator {
    constructor() {
        this.errors = [];
        this.warnings = [];
        this.manifestPath = path.join(__dirname, 'manifest.json');
    }

    validate() {
        console.log('🔍 Validating Chrome Extension Manifest...\n');

        if (!fs.existsSync(this.manifestPath)) {
            this.errors.push('manifest.json file not found');
            return this.reportResults();
        }

        try {
            const manifestContent = fs.readFileSync(this.manifestPath, 'utf8');
            const manifest = JSON.parse(manifestContent);
            
            this.validateBasicStructure(manifest);
            this.validateManifestVersion(manifest);
            this.validatePermissions(manifest);
            this.validateContentScripts(manifest);
            this.validateBackground(manifest);
            this.validateAction(manifest);
            this.validateWebAccessibleResources(manifest);
            this.validateHostPermissions(manifest);
            
        } catch (error) {
            this.errors.push(`Failed to parse manifest.json: ${error.message}`);
        }

        return this.reportResults();
    }

    validateBasicStructure(manifest) {
        const requiredFields = ['manifest_version', 'name', 'version'];
        
        requiredFields.forEach(field => {
            if (!manifest[field]) {
                this.errors.push(`Missing required field: ${field}`);
            }
        });

        if (manifest.name && manifest.name.length > 75) {
            this.warnings.push('Extension name should be 75 characters or less');
        }

        if (manifest.description && manifest.description.length > 132) {
            this.warnings.push('Description should be 132 characters or less');
        }
    }

    validateManifestVersion(manifest) {
        if (manifest.manifest_version !== 3) {
            this.errors.push('Manifest version should be 3 for modern Chrome extensions');
        }
    }

    validatePermissions(manifest) {
        const validPermissions = [
            'activeTab', 'storage', 'scripting', 'tabs', 'webNavigation',
            'background', 'contextMenus', 'cookies', 'downloads', 'history',
            'notifications', 'unlimitedStorage', 'webRequest', 'webRequestBlocking'
        ];

        if (manifest.permissions) {
            manifest.permissions.forEach(permission => {
                if (!validPermissions.includes(permission) && !permission.startsWith('http')) {
                    this.warnings.push(`Unknown permission: ${permission}`);
                }
            });
        }

        // Check for required permissions for our extension
        const requiredPermissions = ['activeTab', 'storage', 'scripting'];
        requiredPermissions.forEach(permission => {
            if (!manifest.permissions || !manifest.permissions.includes(permission)) {
                this.errors.push(`Missing required permission: ${permission}`);
            }
        });
    }

    validateContentScripts(manifest) {
        if (manifest.content_scripts) {
            manifest.content_scripts.forEach((script, index) => {
                if (!script.matches || script.matches.length === 0) {
                    this.errors.push(`Content script ${index} missing matches array`);
                }

                if (!script.js || script.js.length === 0) {
                    this.errors.push(`Content script ${index} missing js files`);
                }

                // Check if files exist
                if (script.js) {
                    script.js.forEach(jsFile => {
                        const filePath = path.join(__dirname, jsFile);
                        if (!fs.existsSync(filePath)) {
                            this.errors.push(`Content script file not found: ${jsFile}`);
                        }
                    });
                }

                if (script.css) {
                    script.css.forEach(cssFile => {
                        const filePath = path.join(__dirname, cssFile);
                        if (!fs.existsSync(filePath)) {
                            this.errors.push(`Content script CSS file not found: ${cssFile}`);
                        }
                    });
                }
            });
        }
    }

    validateBackground(manifest) {
        if (manifest.background) {
            if (manifest.background.scripts) {
                this.errors.push('Manifest V3 should use service_worker instead of scripts in background');
            }

            if (manifest.background.service_worker) {
                const workerPath = path.join(__dirname, manifest.background.service_worker);
                if (!fs.existsSync(workerPath)) {
                    this.errors.push(`Background service worker file not found: ${manifest.background.service_worker}`);
                }
            }
        }
    }

    validateAction(manifest) {
        if (manifest.action) {
            if (manifest.action.default_popup) {
                const popupPath = path.join(__dirname, manifest.action.default_popup);
                if (!fs.existsSync(popupPath)) {
                    this.errors.push(`Popup file not found: ${manifest.action.default_popup}`);
                }
            }

            if (manifest.action.default_icon) {
                // Check if icon files exist (if specified as object)
                if (typeof manifest.action.default_icon === 'object') {
                    Object.values(manifest.action.default_icon).forEach(iconPath => {
                        const fullIconPath = path.join(__dirname, iconPath);
                        if (!fs.existsSync(fullIconPath)) {
                            this.warnings.push(`Icon file not found: ${iconPath}`);
                        }
                    });
                }
            }
        }
    }

    validateWebAccessibleResources(manifest) {
        if (manifest.web_accessible_resources) {
            manifest.web_accessible_resources.forEach((resource, index) => {
                if (!resource.resources || !resource.matches) {
                    this.errors.push(`Web accessible resource ${index} missing resources or matches`);
                }

                if (resource.resources) {
                    resource.resources.forEach(resourcePath => {
                        const fullPath = path.join(__dirname, resourcePath);
                        if (!fs.existsSync(fullPath)) {
                            this.errors.push(`Web accessible resource file not found: ${resourcePath}`);
                        }
                    });
                }
            });
        }
    }

    validateHostPermissions(manifest) {
        if (manifest.host_permissions) {
            manifest.host_permissions.forEach(permission => {
                if (!permission.match(/^https?:\/\//) && permission !== '<all_urls>') {
                    this.warnings.push(`Invalid host permission format: ${permission}`);
                }
            });
        }
    }

    reportResults() {
        console.log('📊 Validation Results:\n');

        if (this.errors.length === 0 && this.warnings.length === 0) {
            console.log('✅ Manifest validation passed! No issues found.');
            return true;
        }

        if (this.errors.length > 0) {
            console.log('❌ Errors found:');
            this.errors.forEach(error => console.log(`   • ${error}`));
            console.log('');
        }

        if (this.warnings.length > 0) {
            console.log('⚠️  Warnings:');
            this.warnings.forEach(warning => console.log(`   • ${warning}`));
            console.log('');
        }

        console.log(`Summary: ${this.errors.length} errors, ${this.warnings.length} warnings`);
        
        if (this.errors.length > 0) {
            console.log('\n❌ Validation failed. Please fix the errors above.');
            return false;
        } else {
            console.log('\n✅ Validation passed with warnings. Extension should work but consider addressing warnings.');
            return true;
        }
    }
}

// Run validation if called directly
if (require.main === module) {
    const validator = new ManifestValidator();
    const isValid = validator.validate();
    process.exit(isValid ? 0 : 1);
}

module.exports = ManifestValidator;