<?php
/**
 * Plugin Name:       Polo & Lifestyle Magazine Reader
 * Description:       Page-turning magazine reader and article pages, fed by the Polo & Lifestyle admin dashboard (replaces Issuu).
 * Version:           1.1.1
 * Requires at least: 6.0
 * Requires PHP:      7.4
 * Author:            Polo & Lifestyle
 * License:           GPL-2.0-or-later
 * Text Domain:       polo-reader
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'POLO_READER_VERSION', '1.1.1' );
define( 'POLO_READER_DIR', plugin_dir_path( __FILE__ ) );
define( 'POLO_READER_URL', plugin_dir_url( __FILE__ ) );

require_once POLO_READER_DIR . 'includes/class-polo-reader-data.php';
require_once POLO_READER_DIR . 'includes/class-polo-reader-render.php';
require_once POLO_READER_DIR . 'includes/class-polo-reader-settings.php';
require_once POLO_READER_DIR . 'includes/class-polo-reader-routes.php';
require_once POLO_READER_DIR . 'includes/class-polo-reader-seo.php';

Polo_Reader_Settings::init();
Polo_Reader_Routes::init();
Polo_Reader_SEO::init();

add_shortcode( 'polo_magazines', array( 'Polo_Reader_Render', 'shortcode_shelf' ) );
add_shortcode( 'polo_latest_issue', array( 'Polo_Reader_Render', 'shortcode_latest' ) );
add_shortcode( 'polo_magazine', array( 'Polo_Reader_Render', 'shortcode_magazine' ) );

// Load the stylesheet in the page head where a shortcode is likely (front page, or a page that contains one),
// so the magazine does not flash unstyled. Elsewhere the shortcode loads it itself.
add_action(
	'wp_enqueue_scripts',
	function () {
		$post = get_post();
		$here = is_front_page() || ( $post && ( has_shortcode( $post->post_content, 'polo_magazine' ) || has_shortcode( $post->post_content, 'polo_magazines' ) || has_shortcode( $post->post_content, 'polo_latest_issue' ) ) );
		if ( $here ) {
			wp_enqueue_style( 'polo-reader', POLO_READER_URL . 'assets/reader.css', array(), POLO_READER_VERSION );
		}
	}
);

register_activation_hook(
	__FILE__,
	function () {
		Polo_Reader_Routes::add_rules();
		flush_rewrite_rules();
	}
);

register_deactivation_hook(
	__FILE__,
	function () {
		flush_rewrite_rules();
	}
);
