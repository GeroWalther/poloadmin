<?php
/**
 * Reads published issues and articles from Supabase (read-only, public key),
 * with a short cache so the website stays fast.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Polo_Reader_Data {

	const ISSUE_LIST_FIELDS   = 'id,slug,title,publication_name,date_publication,cover_url,page_count';
	const ARTICLE_LIST_FIELDS = 'id,slug,doc_id,sort,pages,section,headline,subtitle,lead,image_url';

	/**
	 * GET a Supabase REST resource. Returns decoded rows, or null on error.
	 *
	 * @param string $resource Table name.
	 * @param array  $query    PostgREST query parameters.
	 * @return array|null
	 */
	private static function get( $resource, array $query ) {
		$url = Polo_Reader_Settings::get( 'supabase_url' );
		$key = Polo_Reader_Settings::get( 'supabase_key' );
		if ( ! $url || ! $key ) {
			return null;
		}
		$endpoint  = trailingslashit( $url ) . 'rest/v1/' . rawurlencode( $resource ) . '?' . http_build_query( $query, '', '&', PHP_QUERY_RFC3986 );
		$cache_key = 'polo_reader_' . md5( $endpoint );
		$cached    = get_transient( $cache_key );
		if ( false !== $cached ) {
			return $cached;
		}
		$response = wp_remote_get(
			$endpoint,
			array(
				'timeout' => 10,
				'headers' => array(
					'apikey'        => $key,
					'Authorization' => 'Bearer ' . $key,
					'Accept'        => 'application/json',
				),
			)
		);
		if ( is_wp_error( $response ) || 200 !== (int) wp_remote_retrieve_response_code( $response ) ) {
			return null;
		}
		$rows = json_decode( wp_remote_retrieve_body( $response ), true );
		if ( ! is_array( $rows ) ) {
			return null;
		}
		$minutes = max( 1, (int) Polo_Reader_Settings::get( 'cache_minutes' ) );
		set_transient( $cache_key, $rows, $minutes * MINUTE_IN_SECONDS );
		return $rows;
	}

	/** Published issues, newest first. */
	public static function issues() {
		$rows = self::get(
			'reader_issues',
			array(
				'select' => self::ISSUE_LIST_FIELDS,
				'status' => 'eq.published',
				'order'  => 'date_publication.desc.nullslast,created_at.desc',
			)
		);
		return is_array( $rows ) ? $rows : array();
	}

	/** One published issue with its page pictures, or null. */
	public static function issue( $slug ) {
		$rows = self::get(
			'reader_issues',
			array(
				'select' => '*',
				'status' => 'eq.published',
				'slug'   => 'eq.' . $slug,
				'limit'  => 1,
			)
		);
		return ! empty( $rows[0] ) ? $rows[0] : null;
	}

	/** The articles of an issue (without their text), in order. */
	public static function articles( $issue_id ) {
		$rows = self::get(
			'reader_articles',
			array(
				'select'   => self::ARTICLE_LIST_FIELDS,
				'issue_id' => 'eq.' . $issue_id,
				'order'    => 'sort.asc',
			)
		);
		return is_array( $rows ) ? $rows : array();
	}

	/** One article with its text, or null. */
	public static function article( $issue_id, $slug ) {
		$rows = self::get(
			'reader_articles',
			array(
				'select'   => '*',
				'issue_id' => 'eq.' . $issue_id,
				'slug'     => 'eq.' . $slug,
				'limit'    => 1,
			)
		);
		return ! empty( $rows[0] ) ? $rows[0] : null;
	}

	/** Remove every cached response (after publishing a new issue). */
	public static function flush_cache() {
		global $wpdb;
		$wpdb->query( "DELETE FROM {$wpdb->options} WHERE option_name LIKE '\\_transient\\_polo\\_reader\\_%' OR option_name LIKE '\\_transient\\_timeout\\_polo\\_reader\\_%'" ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
	}
}
