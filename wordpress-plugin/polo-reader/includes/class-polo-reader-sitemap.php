<?php
/**
 * Sitemap provider: every issue and article page.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Polo_Reader_Sitemap extends WP_Sitemaps_Provider {

	public function __construct() {
		$this->name        = 'magazine';
		$this->object_type = 'magazine';
	}

	public function get_url_list( $page_num, $object_subtype = '' ) {
		if ( $page_num > 1 ) {
			return array();
		}
		$urls = array( array( 'loc' => Polo_Reader_Routes::shelf_url() ) );
		foreach ( Polo_Reader_Data::issues() as $issue ) {
			$urls[] = array( 'loc' => Polo_Reader_Routes::issue_url( $issue['slug'] ) );
			foreach ( Polo_Reader_Data::articles( $issue['id'] ) as $article ) {
				$urls[] = array( 'loc' => Polo_Reader_Routes::article_url( $issue['slug'], $article['slug'] ) );
			}
		}
		return $urls;
	}

	public function get_max_num_pages( $object_subtype = '' ) {
		return 1;
	}
}
